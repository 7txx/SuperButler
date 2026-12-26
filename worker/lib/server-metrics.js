// 服务器指标公共查询与格式化（管理端 / 公开状态页共用）

export const OFFLINE_SECONDS = 5400

// 与 schema.sql 中 server_latest 保持一致，供 Worker 首次请求自动建表
export const LATEST_TABLE_SQL = `CREATE TABLE IF NOT EXISTS server_latest (
  server_id      INTEGER PRIMARY KEY,
  ts             INTEGER NOT NULL,
  status         TEXT NOT NULL DEFAULT 'online',
  agent_version  TEXT NOT NULL DEFAULT '',
  os             TEXT NOT NULL DEFAULT '',
  arch           TEXT NOT NULL DEFAULT '',
  uptime_seconds INTEGER,
  cpu            REAL,
  mem_used       INTEGER,
  mem_total      INTEGER,
  swap_used      INTEGER,
  swap_total     INTEGER,
  disk_used      INTEGER,
  disk_total     INTEGER,
  load1          REAL,
  load5          REAL,
  load15         REAL,
  net_rx         INTEGER,
  net_tx         INTEGER,
  traffic_up     INTEGER,
  traffic_down   INTEGER,
  temp           REAL,
  processes      INTEGER,
  tcp_conn       INTEGER,
  udp_conn       INTEGER,
  ping_unicom    REAL,
  loss_unicom    REAL,
  ping_telecom   REAL,
  loss_telecom   REAL,
  ping_mobile    REAL,
  loss_mobile    REAL
)`

const RANGE_SECONDS = {
  '1h': 3600,
  '6h': 21600,
  '24h': 86400,
  '7d': 604800,
  '30d': 2592000
}

// 离线判定窗口可用 KV 键 server:offline_seconds 覆盖（默认 5400 = 上报间隔 1800 × 3）
export async function getOfflineSeconds(kv) {
  try {
    const v = Number(await kv.get('server:offline_seconds'))
    return Number.isFinite(v) && v >= 600 ? Math.min(86400, Math.round(v)) : OFFLINE_SECONDS
  } catch {
    return OFFLINE_SECONDS
  }
}

export function isOnline(row, offlineSeconds = OFFLINE_SECONDS) {
  const lastSeen = row.last_seen ?? row.metrics?.ts
  return lastSeen != null && Math.floor(Date.now() / 1000) - Number(lastSeen) <= offlineSeconds
}

export function parseServerRow(row, metrics = null, offlineSeconds = OFFLINE_SECONDS) {
  // server_latest 中保存了实时状态字段，合并后前端/公开接口字段保持兼容
  const live = metrics || {}
  const merged = {
    ...row,
    last_seen: live.ts ?? row.last_seen ?? null,
    status: live.status ?? row.status,
    agent_version: live.agent_version ?? row.agent_version,
    os: live.os ?? row.os,
    arch: live.arch ?? row.arch,
    uptime_seconds: live.uptime_seconds ?? row.uptime_seconds,
    hidden: !!row.hidden,
    alert_enabled: !!row.alert_enabled,
    metrics: metrics || null
  }
  merged.online = isOnline(merged, offlineSeconds)
  return merged
}

// 每台服务器取最新一条指标：优先读 server_latest（O(服务器数)），
// 老库尚未建表时回退到历史表聚合，避免部署/迁移顺序导致报错
export async function getLatestMetricsMap(db) {
  try {
    const { results } = await db.prepare('SELECT * FROM server_latest').all()
    const map = new Map()
    for (const r of results) map.set(r.server_id, r)
    return map
  } catch {
    const { results } = await db.prepare(
      `SELECT m.* FROM server_metrics m
       JOIN (SELECT server_id, MAX(id) AS id FROM server_metrics GROUP BY server_id) x
         ON x.id = m.id`
    ).all()
    const map = new Map()
    for (const r of results) map.set(r.server_id, r)
    return map
  }
}

export async function getServersWithMetrics(db, where = '', offlineSeconds = OFFLINE_SECONDS) {
  const [servers, metrics] = await Promise.all([
    db.prepare(`SELECT * FROM servers ${where} ORDER BY sort_order ASC, id ASC`).all(),
    getLatestMetricsMap(db)
  ])
  return servers.results.map((row) => parseServerRow(row, metrics.get(row.id), offlineSeconds))
}

// 历史曲线数据：按时间桶聚合，控制单次返回点数
export async function getServerHistory(db, serverId, range = '24h') {
  const sec = RANGE_SECONDS[range] || RANGE_SECONDS['24h']
  const cutoff = Math.floor(Date.now() / 1000) - sec
  const bucket =
    sec <= 3600 ? 60 : sec <= 21600 ? 120 : sec <= 86400 ? 300 : sec <= 604800 ? 1800 : 7200

  const { results } = await db.prepare(
    `SELECT CAST(ts / ? AS INTEGER) * ? AS ts,
            ROUND(AVG(cpu), 1) AS cpu,
            ROUND(AVG(mem_used), 0) AS mem_used,
            ROUND(AVG(mem_total), 0) AS mem_total,
            ROUND(AVG(swap_used), 0) AS swap_used,
            ROUND(AVG(swap_total), 0) AS swap_total,
            ROUND(AVG(disk_used), 0) AS disk_used,
            ROUND(AVG(disk_total), 0) AS disk_total,
            ROUND(AVG(net_rx), 0) AS net_rx,
            ROUND(AVG(net_tx), 0) AS net_tx,
            MAX(traffic_up) AS traffic_up,
            MAX(traffic_down) AS traffic_down,
            ROUND(AVG(load1), 2) AS load1,
            ROUND(AVG(ping_unicom), 1) AS ping_unicom,
            ROUND(AVG(loss_unicom), 1) AS loss_unicom,
            ROUND(AVG(ping_telecom), 1) AS ping_telecom,
            ROUND(AVG(loss_telecom), 1) AS loss_telecom,
            ROUND(AVG(ping_mobile), 1) AS ping_mobile,
            ROUND(AVG(loss_mobile), 1) AS loss_mobile
     FROM server_metrics
     WHERE server_id = ? AND ts >= ?
     GROUP BY CAST(ts / ? AS INTEGER)
     ORDER BY ts ASC`
  )
    .bind(bucket, bucket, serverId, cutoff, bucket)
    .all()
  return { range, bucket, points: results }
}
