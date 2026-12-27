// 服务器 Agent 上报接口（公开访问，用每台服务器独立的 agent_token 鉴权）

import { Hono } from 'hono'

const routes = new Hono()

function toNum(v, def = 0) {
  const n = Number(v)
  return Number.isFinite(n) ? n : def
}

function toInt(v, def = 0) {
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? Math.max(0, n) : def
}

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v))
}

// 三网探测：{delay: ms|null, loss: 0~100|null}
function parseProbe(obj) {
  if (!obj || typeof obj !== 'object') return [null, null]
  const d = obj.delay == null || obj.delay === '' ? null : toNum(obj.delay, 0)
  const l = obj.loss == null || obj.loss === '' ? null : clamp(toNum(obj.loss, 0), 0, 100)
  return [d == null ? null : clamp(d, 0, 99999), l]
}

// POST /api/agent/report
routes.post('/report', async (c) => {
  const token = String(c.req.header('X-Agent-Token') || '').trim()
  if (!token) return c.json({ error: '缺少 Agent Token' }, 401)

  const server = await c.env.DB.prepare('SELECT * FROM servers WHERE agent_token=?')
    .bind(token)
    .first()
  if (!server) return c.json({ error: 'Agent Token 无效' }, 401)

  const body = await c.req.json().catch(() => null)
  if (!body || typeof body !== 'object') return c.json({ error: '数据格式错误' }, 400)

  const now = Math.floor(Date.now() / 1000)
  const mem = body.mem || {}
  const swap = body.swap || {}
  const disk = body.disk || {}
  const net = body.net || {}
  const load = Array.isArray(body.load) ? body.load : []

  const agentVersion = String(body.agent_version || '').slice(0, 40)
  const os = String(body.os || '').slice(0, 120)
  const arch = String(body.arch || '').slice(0, 40)
  const uptime = body.uptime == null ? null : toInt(body.uptime, 0)
  const temp = body.temp == null || body.temp === '' ? null : toNum(body.temp, 0)

  const cpu = clamp(toNum(body.cpu, 0), 0, 100)
  const memUsed = toInt(mem.used, 0)
  const memTotal = toInt(mem.total, 0)
  const swapUsed = toInt(swap.used, 0)
  const swapTotal = toInt(swap.total, 0)
  const diskUsed = toInt(disk.used, 0)
  const diskTotal = toInt(disk.total, 0)
  const load1 = toNum(load[0], 0)
  const load5 = toNum(load[1], 0)
  const load15 = toNum(load[2], 0)
  const netRx = toInt(net.rx, 0)
  const netTx = toInt(net.tx, 0)
  const trafficUp = toInt(net.month_tx, 0)
  const trafficDown = toInt(net.month_rx, 0)
  const processes = body.processes == null ? null : toInt(body.processes, 0)
  const tcpConn = body.tcp == null ? null : toInt(body.tcp, 0)
  const udpConn = body.udp == null ? null : toInt(body.udp, 0)

  const ping = body.ping && typeof body.ping === 'object' ? body.ping : {}
  const [unicomDelay, unicomLoss] = parseProbe(ping.unicom)
  const [telecomDelay, telecomLoss] = parseProbe(ping.telecom)
  const [mobileDelay, mobileLoss] = parseProbe(ping.mobile)

  // 默认 30 分钟上报一次，指标历史与上报同频落盘；实时状态写 server_latest（1 行 upsert）。
  // 可用 KV 键 server:report_interval 调整（300~3600 秒），无需改代码重新部署。
  const rawInterval = Number(await c.env.KV.get('server:report_interval'))
  const REPORT_INTERVAL = Number.isFinite(rawInterval) && rawInterval >= 300
    ? Math.min(3600, Math.round(rawInterval))
    : 1800
  const HISTORY_INTERVAL = REPORT_INTERVAL

  const metricValues = [
    cpu, memUsed, memTotal, swapUsed, swapTotal,
    diskUsed, diskTotal, load1, load5, load15,
    netRx, netTx, trafficUp, trafficDown, temp,
    processes, tcpConn, udpConn,
    unicomDelay, unicomLoss, telecomDelay, telecomLoss, mobileDelay, mobileLoss
  ]

  // 上次历史落盘时间必须读 server_metrics 自身：server_latest.ts 每次上报都会刷新，
  // 不能用来判断历史节流，否则上报间隔 < HISTORY_INTERVAL 时历史会永久停更。
  // 走 idx_server_metrics_server_ts(server_id, ts) 索引，只读 1 行。
  let lastMetricTs = null
  let latestReady = true
  try {
    const prev = await c.env.DB.prepare('SELECT MAX(ts) AS ts FROM server_metrics WHERE server_id=?')
      .bind(server.id)
      .first()
    lastMetricTs = prev?.ts ?? null
  } catch {
    latestReady = false
  }

  if (latestReady) {
    const latestCols = [
      'ts', 'status', 'agent_version', 'os', 'arch', 'uptime_seconds',
      'cpu', 'mem_used', 'mem_total', 'swap_used', 'swap_total',
      'disk_used', 'disk_total', 'load1', 'load5', 'load15',
      'net_rx', 'net_tx', 'traffic_up', 'traffic_down', 'temp',
      'processes', 'tcp_conn', 'udp_conn',
      'ping_unicom', 'loss_unicom', 'ping_telecom', 'loss_telecom', 'ping_mobile', 'loss_mobile'
    ]
    const latestStmt = c.env.DB.prepare(
      `INSERT INTO server_latest (server_id, ${latestCols.join(', ')}) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ` +
      `ON CONFLICT(server_id) DO UPDATE SET ${latestCols.map((k) => `${k}=excluded.${k}`).join(', ')}`
    )
    await latestStmt.bind(
      server.id,
      now, 'online', agentVersion, os, arch, uptime,
      ...metricValues
    ).run()
  } else {
    // 兼容尚未建 server_latest 的老库
    await c.env.DB.prepare(
      `UPDATE servers
          SET status='online', last_seen=?, agent_version=?, os=?, arch=?, uptime_seconds=?
        WHERE id=?`
    )
      .bind(now, agentVersion, os, arch, uptime, server.id)
      .run()
  }

  if (!latestReady || lastMetricTs == null || now - Number(lastMetricTs) >= HISTORY_INTERVAL) {
    await c.env.DB.prepare(
      `INSERT INTO server_metrics
         (server_id, ts, cpu, mem_used, mem_total, swap_used, swap_total,
          disk_used, disk_total, load1, load5, load15, net_rx, net_tx,
          traffic_up, traffic_down, temp, processes, tcp_conn, udp_conn, uptime_seconds,
          ping_unicom, loss_unicom, ping_telecom, loss_telecom, ping_mobile, loss_mobile)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
      .bind(
        server.id,
        now,
        cpu, memUsed, memTotal, swapUsed, swapTotal,
        diskUsed, diskTotal, load1, load5, load15,
        netRx, netTx, trafficUp, trafficDown, temp,
        processes, tcpConn, udpConn, uptime,
        unicomDelay, unicomLoss, telecomDelay, telecomLoss, mobileDelay, mobileLoss
      )
      .run()
  }

  return c.json({ ok: true, server: server.name, ts: now, interval: REPORT_INTERVAL })
})

export default routes
