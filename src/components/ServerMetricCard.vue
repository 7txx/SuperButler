<template>
  <div
    class="server-card rounded-xl border border-white/10 bg-white/[0.03] p-4 transition hover:border-brand-400/40 hover:bg-white/[0.05]"
  >
    <!-- 头部 -->
    <div class="flex items-start justify-between gap-2">
      <div class="flex min-w-0 items-start gap-2">
        <span class="mt-0.5 text-xl leading-none">{{ flagText(row) }}</span>
        <div class="min-w-0">
          <div class="flex min-w-0 flex-wrap items-center gap-1.5">
            <span class="truncate font-medium text-white">{{ row.name }}</span>
            <span
              class="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium"
              :class="row.online ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/10 text-brand-200/50'"
            >
              {{ row.online ? '在线' : '离线' }}
            </span>
            <span v-if="row.hidden" class="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-brand-200/50">隐藏</span>
          </div>
          <div class="truncate text-xs text-brand-200/40">{{ row.region || row.ip || '—' }}</div>
        </div>
      </div>
      <div class="flex shrink-0 items-center">
        <slot name="actions" />
        <button
          class="rounded-md px-1.5 py-1 text-[11px] text-brand-300/70 transition hover:bg-brand-500/15 hover:text-brand-200"
          title="查看历史曲线"
          @click="$emit('detail', row)"
        >
          曲线
        </button>
      </div>
    </div>

    <!-- 在线时长 / 地址 -->
    <div class="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-brand-200/40">
      <span>已运行 <b class="font-medium text-brand-100/80">{{ uptimeText(m.uptime_seconds) }}</b></span>
      <span class="truncate font-mono">{{ row.ip || '—' }}</span>
    </div>

    <!-- 四项资源条 -->
    <div v-if="hasMetrics" class="mt-3 space-y-2.5">
      <div
        v-for="bar in bars"
        :key="bar.label"
        :title="bar.title || ''"
      >
        <div class="mb-1 flex items-center justify-between text-[11px]">
          <span class="text-brand-200/45">{{ bar.label }}</span>
          <span class="font-mono text-brand-100/80">{{ bar.value }}</span>
        </div>
        <div class="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
          <div
            class="h-full rounded-full bg-gradient-to-r transition-all duration-500"
            :class="bar.gradient"
            :style="{ width: Math.max(0, Math.min(100, bar.percent)) + '%' }"
          />
        </div>
      </div>
    </div>
    <div v-else class="mt-3 rounded-lg border border-white/5 bg-ink-800/40 px-3 py-4 text-center text-xs text-brand-200/35">
      等待 Agent 上报指标…
    </div>

    <!-- 实时速率 + 三网 -->
    <div v-if="hasMetrics" class="mt-3 border-t border-white/5 pt-2.5">
      <div class="flex items-center justify-between text-[11px]">
        <span class="text-brand-200/40">实时速率</span>
        <span class="font-mono text-brand-100/75">
          ↑ {{ fmtBytes(m.net_tx) }}/s &nbsp; ↓ {{ fmtBytes(m.net_rx) }}/s
        </span>
      </div>

      <div v-if="hasPing" class="mt-2.5 space-y-1.5">
        <div class="text-[11px] text-brand-200/40">三网延迟 / 丢包</div>
        <div v-for="isp in pingRows" :key="isp.key" class="flex items-center gap-2">
          <span class="w-7 shrink-0 text-[11px] text-brand-200/45">{{ isp.label }}</span>
          <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
            <div
              class="h-full rounded-full transition-all duration-500"
              :class="isp.tone.bar"
              :style="{ width: isp.tone.width + '%' }"
            />
          </div>
          <span class="w-28 shrink-0 text-right font-mono text-[11px]" :class="isp.tone.text">
            {{ isp.delay == null ? '—' : `${Math.round(isp.delay)}ms` }}
            <span class="text-brand-200/35">/ {{ isp.loss == null ? '—' : `${Number(isp.loss).toFixed(0)}%` }}</span>
          </span>
        </div>
      </div>
    </div>

    <div class="mt-3 flex items-center justify-between text-[11px] text-brand-200/30">
      <span>{{ systemText(row) }}</span>
      <span>最后上报 {{ lastSeenText(row) }}</span>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  row: { type: Object, required: true }
})
defineEmits(['detail'])

const m = computed(() => props.row.metrics || {})
const hasMetrics = computed(() => !!props.row.metrics)

const bars = computed(() => {
  const x = m.value
  const memP = pct(x.mem_used, x.mem_total)
  const diskP = pct(x.disk_used, x.disk_total)
  const traffic = (Number(x.traffic_up) || 0) + (Number(x.traffic_down) || 0)
  return [
    { label: 'CPU', value: fmtPct(x.cpu), percent: clamp(x.cpu, 0, 100), gradient: barGradient(x.cpu) },
    { label: '内存', value: `${fmtBytes(x.mem_used)} / ${fmtBytes(x.mem_total)}`, percent: memP, gradient: barGradient(memP) },
    { label: '硬盘', value: `${fmtBytes(x.disk_used)} / ${fmtBytes(x.disk_total)}`, percent: diskP, gradient: barGradient(diskP) },
    {
      label: '累计流量',
      value: `↑ ${fmtBytes(x.traffic_up)}  ↓ ${fmtBytes(x.traffic_down)}`,
      percent: clamp(traffic / 107374182400 * 100, 0, 100),
      gradient: 'from-sky-400 to-brand-400',
      title: '按 100GB 参考刻度显示'
    }
  ]
})

const isps = [
  { key: 'unicom', label: '联通' },
  { key: 'telecom', label: '电信' },
  { key: 'mobile', label: '移动' }
]

const pingRows = computed(() =>
  isps.map((isp) => ({
    ...isp,
    delay: m.value[`ping_${isp.key}`] ?? null,
    loss: m.value[`loss_${isp.key}`] ?? null,
    tone: pingTone(m.value[`ping_${isp.key}`], m.value[`loss_${isp.key}`])
  }))
)

const hasPing = computed(() => pingRows.value.some((x) => x.delay != null))

function clamp(v, min, max) {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : 0
}

function pct(used, total) {
  const t = Number(total) || 0
  return t > 0 ? clamp((Number(used) || 0) / t * 100, 0, 100) : 0
}

function fmtPct(v) {
  return `${Number(v || 0).toFixed(1)}%`
}

function fmtBytes(b, digits = 1) {
  const n = Number(b) || 0
  if (Math.abs(n) < 1024) return `${Math.round(n)} B`
  if (Math.abs(n) < 1048576) return `${(n / 1024).toFixed(digits)} KB`
  if (Math.abs(n) < 1073741824) return `${(n / 1048576).toFixed(digits)} MB`
  if (Math.abs(n) < 1099511627776) return `${(n / 1073741824).toFixed(digits)} GB`
  return `${(n / 1099511627776).toFixed(digits)} TB`
}

function barGradient(p) {
  if (p >= 85) return 'from-rose-500 to-red-400'
  if (p >= 60) return 'from-amber-400 to-yellow-300'
  return 'from-brand-400 to-cyan-300'
}

function pingTone(delay, loss) {
  if (delay == null) return { bar: 'bg-brand-500/25', text: 'text-brand-200/40', width: 4 }
  const d = Number(delay)
  const l = Number(loss || 0)
  const width = Math.min(100, Math.max(8, d / 300 * 100))
  if (l > 0 || d >= 200) return { bar: 'bg-gradient-to-r from-rose-400 to-red-400', text: 'text-rose-300', width }
  if (d >= 80) return { bar: 'bg-gradient-to-r from-amber-400 to-yellow-300', text: 'text-amber-300', width }
  return { bar: 'bg-gradient-to-r from-emerald-400 to-teal-300', text: 'text-emerald-300', width }
}

function uptimeText(sec) {
  const s = Number(sec) || 0
  if (s <= 0) return '—'
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  if (d > 0) return `${d}天 ${h}小时`
  if (h > 0) return `${h}小时 ${Math.floor((s % 3600) / 60)}分`
  return `${Math.floor(s / 60)}分钟`
}

function systemText(row) {
  return [row.os, row.arch].filter(Boolean).join(' / ') || '—'
}

function lastSeenText(row) {
  if (!row.last_seen) return '从未上报'
  const d = new Date(Number(row.last_seen) * 1000)
  const pad = (n) => String(n).padStart(2, '0')
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function flagText(row) {
  const f = String(row.flag || '').trim()
  if (!f) return '🏳️'
  if (/^[a-zA-Z]{2}$/.test(f)) {
    return String.fromCodePoint(
      ...f.toUpperCase().split('').map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)
    )
  }
  return f
}
</script>
