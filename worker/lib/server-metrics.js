// 服务器指标公共查询与格式化（管理端 / 公开状态页共用）

export const OFFLINE_SECONDS = 180

const RANGE_SECONDS = {
  '1h': 3600,
  '6h': 21600,
  '24h': 86400,
  '7d': 604800,
  '30d': 2592000
}

export function isOnline(row) {
  return row.last_seen != null && Math.floor(Date.now() / 1000) - Number(row.last_seen) <= OFFLINE_SECONDS
}

export function parseServerRow(row, metrics = null) {
  return {
    ...row,
    hidden: !!row.hidden,
    alert_enabled: !!row.alert_enabled,
    online: isOnline(row),
    metrics: metrics || null
  }
}

// 每台服务器取最新一条指标（按最大 id，避免同一秒重复上报导致重复行）
export async function getLatestMetricsMap(db) {
  const { results } = await db.prepare(
    `SELECT m.* FROM server_metrics m
     JOIN (SELECT server_id, MAX(id) AS id FROM server_metrics GROUP BY server_id) x
       ON x.id = m.id`
  ).all()
  const map = new Map()
  for (const r of results) map.set(r.server_id, r)
  return map
}

export async function getServersWithMetrics(db, where = '') {
  const [servers, metrics] = await Promise.all([
    db.prepare(`SELECT * FROM servers ${where} ORDER BY sort_order ASC, id ASC`).all(),
    getLatestMetricsMap(db)
  ])
  return servers.results.map((row) => parseServerRow(row, metrics.get(row.id)))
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
