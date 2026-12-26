<template>
  <div v-loading="loading" class="space-y-3">
    <!-- 范围与指标 -->
    <div class="flex flex-wrap items-center justify-between gap-2">
      <el-radio-group v-model="activeTab" size="small">
        <el-radio-button v-for="t in tabs" :key="t.key" :value="t.key">{{ t.label }}</el-radio-button>
      </el-radio-group>
      <div class="flex items-center gap-1.5">
        <el-radio-group v-model="range" size="small" @change="load">
          <el-radio-button value="1h">1小时</el-radio-button>
          <el-radio-button value="24h">24小时</el-radio-button>
          <el-radio-button value="7d">7天</el-radio-button>
          <el-radio-button value="30d">30天</el-radio-button>
        </el-radio-group>
        <el-button circle size="small" :icon="Refresh" @click="load" />
      </div>
    </div>

    <!-- 图例与当前值 -->
    <div class="flex flex-wrap items-center gap-4 text-xs">
      <div v-for="s in currentSeries" :key="s.key" class="flex items-center gap-1.5">
        <span class="inline-block h-2 w-2 rounded-full" :style="{ background: s.color }" />
        <span class="text-brand-200/55">{{ s.label }}</span>
        <span class="font-mono text-white">{{ latestText(s) }}</span>
      </div>
    </div>

    <!-- SVG 折线图 -->
    <div v-if="points.length > 1" class="rounded-xl border border-white/5 bg-ink-800/50 p-2">
      <svg viewBox="0 0 600 186" class="h-auto w-full" preserveAspectRatio="none">
        <!-- 水平网格 -->
        <g v-for="i in 5" :key="i">
          <line
            x1="44"
            :y1="12 + (i - 1) * 38"
            x2="588"
            :y2="12 + (i - 1) * 38"
            stroke="rgba(255,255,255,0.07)"
            stroke-width="1"
          />
          <text
            x="38"
            :y="15 + (i - 1) * 38"
            text-anchor="end"
            fill="rgba(213,199,255,0.45)"
            font-size="10"
          >
            {{ fmtAxis(maxY * (5 - i) / 4) }}
          </text>
        </g>

        <!-- 折线 -->
        <polyline
          v-for="s in currentSeries"
          :key="s.key"
          :points="linePoints(s)"
          fill="none"
          :stroke="s.color"
          stroke-width="2"
          stroke-linejoin="round"
          stroke-linecap="round"
        />

        <!-- 时间刻度 -->
        <text x="44" y="182" fill="rgba(213,199,255,0.45)" font-size="10">{{ timeLabel(points[0].ts) }}</text>
        <text x="588" y="182" text-anchor="end" fill="rgba(213,199,255,0.45)" font-size="10">
          {{ timeLabel(points[points.length - 1].ts) }}
        </text>
      </svg>
    </div>
    <div v-else class="rounded-xl border border-white/5 bg-ink-800/40 py-10 text-center text-xs text-brand-200/40">
      暂无历史数据，Agent 上报一段时间后即可查看曲线
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { Refresh } from '@element-plus/icons-vue'
import { api } from '../api.js'

const props = defineProps({
  apiBase: { type: String, required: true },
  visible: { type: Boolean, default: true }
})

const loading = ref(false)
const points = ref([])
const range = ref('24h')
const activeTab = ref('cpu')

const tabs = [
  {
    key: 'cpu',
    label: 'CPU',
    series: [{ key: 'cpu', label: 'CPU', color: '#966bff', fmt: (v) => `${Number(v || 0).toFixed(1)}%`, minMax: [0, 100] }]
  },
  {
    key: 'mem',
    label: '内存',
    series: [{ key: 'mem_pct', label: '内存占用', color: '#38bdf8', fmt: (v) => `${Number(v || 0).toFixed(1)}%`, minMax: [0, 100] }]
  },
  {
    key: 'disk',
    label: '硬盘',
    series: [{ key: 'disk_pct', label: '硬盘占用', color: '#fbbf24', fmt: (v) => `${Number(v || 0).toFixed(1)}%`, minMax: [0, 100] }]
  },
  {
    key: 'net',
    label: '网速',
    series: [
      { key: 'net_rx_kb', label: '下行', color: '#34d399', fmt: (v) => `${fmtSpeed(v)}/s` },
      { key: 'net_tx_kb', label: '上行', color: '#f472b6', fmt: (v) => `${fmtSpeed(v)}/s` }
    ]
  },
  {
    key: 'traffic',
    label: '月流量',
    series: [
      { key: 'traffic_down_mb', label: '下行累计', color: '#34d399', fmt: (v) => `${fmtMB(v)}` },
      { key: 'traffic_up_mb', label: '上行累计', color: '#f472b6', fmt: (v) => `${fmtMB(v)}` }
    ]
  },
  {
    key: 'ping',
    label: '三网延迟',
    series: [
      { key: 'ping_telecom', label: '电信', color: '#34d399', fmt: (v) => `${Math.round(v || 0)}ms` },
      { key: 'ping_unicom', label: '联通', color: '#38bdf8', fmt: (v) => `${Math.round(v || 0)}ms` },
      { key: 'ping_mobile', label: '移动', color: '#fbbf24', fmt: (v) => `${Math.round(v || 0)}ms` }
    ]
  }
]

const currentTab = computed(() => tabs.find((t) => t.key === activeTab.value) || tabs[0])
const currentSeries = computed(() => currentTab.value.series)

const chartPoints = computed(() =>
  points.value.map((p) => ({
    ...p,
    mem_pct: p.mem_total > 0 ? (p.mem_used / p.mem_total) * 100 : 0,
    disk_pct: p.disk_total > 0 ? (p.disk_used / p.disk_total) * 100 : 0,
    net_rx_kb: (Number(p.net_rx) || 0) / 1024,
    net_tx_kb: (Number(p.net_tx) || 0) / 1024,
    traffic_down_mb: (Number(p.traffic_down) || 0) / 1048576,
    traffic_up_mb: (Number(p.traffic_up) || 0) / 1048576
  }))
)

const maxY = computed(() => {
  const s = currentSeries.value[0]
  if (s.minMax) return s.minMax[1]
  let max = 0
  for (const p of chartPoints.value) {
    for (const ser of currentSeries.value) {
      const v = Number(p[ser.key])
      if (Number.isFinite(v) && v > max) max = v
    }
  }
  return max > 0 ? max * 1.2 : 100
})

function linePoints(ser) {
  const pts = chartPoints.value
  if (!pts.length) return ''
  const top = 12
  const height = 152
  const left = 44
  const width = 544
  const x = (i) => left + (pts.length === 1 ? width / 2 : (i / (pts.length - 1)) * width)
  const y = (v) => {
    const n = Number(v)
    const val = Number.isFinite(n) ? Math.min(maxY.value, Math.max(0, n)) : 0
    return top + height - (val / (maxY.value || 1)) * height
  }
  return pts.map((p, i) => `${x(i).toFixed(1)},${y(p[ser.key]).toFixed(1)}`).join(' ')
}

function latestText(ser) {
  const pts = chartPoints.value
  if (!pts.length) return '—'
  return ser.fmt(pts[pts.length - 1][ser.key])
}

function fmtAxis(v) {
  if (v >= 1000) return `${(v / 1000).toFixed(0)}k`
  if (v >= 10) return v.toFixed(0)
  return v.toFixed(1)
}

function fmtSpeed(kb) {
  if (kb >= 1024) return `${(kb / 1024).toFixed(1)} MB`
  return `${Number(kb || 0).toFixed(0)} KB`
}

function fmtMB(mb) {
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`
  return `${Number(mb || 0).toFixed(0)} MB`
}

function timeLabel(ts) {
  const d = new Date(Number(ts) * 1000)
  const pad = (n) => String(n).padStart(2, '0')
  if (range.value === '7d' || range.value === '30d') {
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  }
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

async function load() {
  if (!props.visible) return
  loading.value = true
  try {
    const data = await api.get(`${props.apiBase}?range=${range.value}`)
    points.value = data.points || []
  } finally {
    loading.value = false
  }
}

watch(() => [props.visible, props.apiBase], ([v]) => {
  if (v) load()
}, { immediate: true })
</script>
