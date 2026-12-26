<template>
  <el-card>
    <!-- 标题与统计 -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 class="text-2xl font-bold text-white">服务器</h2>
      <div class="flex flex-wrap items-center gap-2 text-xs">
        <span class="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-brand-200/70">
          服务器总数 <b class="ml-1 text-sm text-white">{{ stats.total }}</b>
        </span>
        <span class="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-brand-200/70">
          在线节点 <b class="ml-1 text-sm text-emerald-400">{{ stats.online }}</b>
          <span class="text-brand-200/30">/</span>
          <b class="text-sm text-white">{{ stats.total }}</b>
        </span>
        <span class="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-brand-200/70">
          节点分组 <b class="ml-1 text-sm text-white">{{ stats.groups }}</b>
        </span>
        <span class="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-brand-200/70">
          隐藏节点 <b class="ml-1 text-sm text-white">{{ stats.hidden }}</b>
        </span>
      </div>
    </div>

    <!-- 筛选与操作 -->
    <div class="mt-4 flex flex-wrap items-center gap-2">
      <el-radio-group v-model="filter" size="small">
        <el-radio-button value="">全部</el-radio-button>
        <el-radio-button value="online">在线</el-radio-button>
        <el-radio-button value="offline">离线</el-radio-button>
      </el-radio-group>
      <el-input
        v-model="q"
        placeholder="查找服务器"
        clearable
        size="small"
        :prefix-icon="Search"
        class="w-44"
      />
      <el-button circle size="small" :icon="Refresh" @click="load" />

      <div class="ml-auto flex flex-wrap items-center gap-2">
        <el-select v-model="group" placeholder="全部分组" clearable size="small" class="w-28">
          <el-option v-for="g in groups" :key="g" :label="g" :value="g" />
        </el-select>
        <el-button size="small" :loading="checking" @click="checkNow">手动</el-button>
        <el-select v-model="sortKey" size="small" class="w-24">
          <el-option label="名称" value="name" />
          <el-option label="状态" value="status" />
        </el-select>
        <el-select v-model="sortOrder" size="small" class="w-24">
          <el-option label="升序" value="asc" />
          <el-option label="降序" value="desc" />
        </el-select>
        <el-button type="primary" size="small" :icon="Plus" @click="openCreate">添加服务器</el-button>
      </div>
    </div>

    <!-- 服务器节点 -->
    <div class="mt-5 rounded-2xl border border-white/5 bg-white/[0.02] p-4">
      <div class="mb-3 flex items-center justify-between">
        <div class="text-sm font-medium text-white">服务器节点</div>
        <div class="flex items-center gap-3">
          <div class="text-xs text-brand-200/40">当前 {{ list.length }} 个</div>
          <el-radio-group v-model="view" size="small">
            <el-radio-button value="grid" title="卡片视图">
              <el-icon><Grid /></el-icon>
            </el-radio-button>
            <el-radio-button value="list" title="列表视图">
              <el-icon><List /></el-icon>
            </el-radio-button>
          </el-radio-group>
        </div>
      </div>

      <div
        v-if="view === 'grid'"
        v-loading="loading"
        class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
      >
        <ServerMetricCard
          v-for="row in list"
          :key="row.id"
          :row="row"
          @detail="openHistory"
        >
          <template #actions>
            <el-button link size="small" title="编辑" @click="openEdit(row)">
              <el-icon><EditPen /></el-icon>
            </el-button>
            <el-button link size="small" title="复制" @click="duplicate(row)">
              <el-icon><CopyDocument /></el-icon>
            </el-button>
            <el-button link size="small" title="安装命令" @click="openInstall(row)">
              <el-icon><Monitor /></el-icon>
            </el-button>
            <el-button link size="small" type="danger" title="删除" @click="remove(row)">
              <el-icon><Delete /></el-icon>
            </el-button>
          </template>
        </ServerMetricCard>
      </div>

      <!-- 列表视图：表头与数据行共用同一滚动容器和列宽，避免横向滚动错位 -->
      <div v-else v-loading="loading" class="server-list-scroll">
        <div class="server-list-inner">
          <div class="server-list-row server-list-head">
            <div
              v-for="col in LIST_COLS"
              :key="col.key"
              :style="colStyle(col)"
              class="server-list-cell text-xs font-medium text-brand-200/60"
            >
              {{ col.label }}
            </div>
          </div>

          <div
            v-for="row in list"
            :key="row.id"
            class="server-list-row server-list-data"
          >
            <div :style="colStyle('server')" class="server-list-cell">
              <div class="flex min-w-0 items-center gap-2">
                <span class="text-lg leading-none">{{ flagText(row) }}</span>
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5">
                    <span class="truncate text-white">{{ row.name }}</span>
                    <span
                      v-if="row.hidden"
                      class="shrink-0 rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] text-brand-200/50"
                    >
                      隐藏
                    </span>
                  </div>
                  <div class="truncate text-[11px] text-brand-200/40">{{ row.region || '—' }}</div>
                  <div v-if="row.ip" class="flex items-center gap-1 text-[11px] text-brand-200/50">
                    <span class="truncate">{{ row.ip }}</span>
                    <button
                      class="shrink-0 text-brand-200/40 transition hover:text-brand-300"
                      title="复制 IP"
                      @click="copy(row.ip)"
                    >
                      <el-icon class="text-xs"><CopyDocument /></el-icon>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div :style="colStyle('status')" class="server-list-cell">
              <span
                class="rounded-full px-2 py-0.5 text-[11px] font-medium"
                :class="row.online ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/10 text-brand-200/50'"
              >
                {{ row.online ? '在线' : '离线' }}
              </span>
            </div>

            <div :style="colStyle('cpu')" class="server-list-cell">
              {{ row.metrics ? Number(row.metrics.cpu || 0).toFixed(1) + '%' : '—' }}
            </div>

            <div :style="colStyle('mem')" class="server-list-cell">
              {{ row.metrics ? `${fmtSize(row.metrics.mem_used)} / ${fmtSize(row.metrics.mem_total)}` : '—' }}
            </div>

            <div :style="colStyle('disk')" class="server-list-cell">
              {{ row.metrics ? `${fmtSize(row.metrics.disk_used)} / ${fmtSize(row.metrics.disk_total)}` : '—' }}
            </div>

            <div :style="colStyle('traffic')" class="server-list-cell">
              {{ row.metrics ? `↑ ${fmtSize(row.metrics.traffic_up)} ↓ ${fmtSize(row.metrics.traffic_down)}` : '—' }}
            </div>

            <div :style="colStyle('ping')" class="server-list-cell">
              <span v-if="hasPing(row)" class="font-mono text-xs">
                联 {{ pingShort(row.metrics.ping_unicom) }} · 电 {{ pingShort(row.metrics.ping_telecom) }} · 移 {{ pingShort(row.metrics.ping_mobile) }}
              </span>
              <span v-else class="text-brand-200/30">—</span>
            </div>

            <div :style="colStyle('agent')" class="server-list-cell">{{ row.agent_version || '—' }}</div>

            <div :style="colStyle('os')" class="server-list-cell">{{ systemText(row) }}</div>

            <div :style="colStyle('group')" class="server-list-cell">{{ row.group_name || '—' }}</div>

            <div :style="colStyle('bill')" class="server-list-cell">{{ row.bill || '—' }}</div>

            <div :style="colStyle('last')" class="server-list-cell text-brand-200/60">{{ lastSeenText(row) }}</div>

            <div :style="colStyle('actions')" class="server-list-cell">
              <el-button link size="small" title="历史曲线" @click="openHistory(row)">
                <el-icon><TrendCharts /></el-icon>
              </el-button>
              <el-button link size="small" title="编辑" @click="openEdit(row)">
                <el-icon><EditPen /></el-icon>
              </el-button>
              <el-button link size="small" title="复制" @click="duplicate(row)">
                <el-icon><CopyDocument /></el-icon>
              </el-button>
              <el-button link size="small" title="安装命令" @click="openInstall(row)">
                <el-icon><Monitor /></el-icon>
              </el-button>
              <el-button link size="small" type="danger" title="删除" @click="remove(row)">
                <el-icon><Delete /></el-icon>
              </el-button>
            </div>
          </div>

          <div v-if="!list.length && !loading" class="py-10 text-center text-sm text-brand-200/40">
            暂无服务器
          </div>
        </div>
      </div>

      <div v-if="view === 'grid' && !loading && !list.length" class="py-12 text-center text-sm text-brand-200/40">
        暂无服务器
      </div>
    </div>

    <!-- 添加 / 编辑 -->
    <el-dialog v-model="dialog" :title="form.id ? '编辑服务器' : '添加服务器'" width="560px">
      <el-form :model="form" label-width="92px">
        <el-form-item label="名称" required>
          <el-input v-model="form.name" placeholder="如：香港" />
        </el-form-item>
        <el-form-item label="地区">
          <el-input v-model="form.region" placeholder="如：Hong Kong, HK" />
        </el-form-item>
        <el-form-item label="国旗">
          <el-input v-model="form.flag" placeholder="两位国家代码，如 HK" maxlength="8" />
        </el-form-item>
        <el-form-item label="IP 地址">
          <el-input v-model="form.ip" placeholder="如：155.103.158.130" />
        </el-form-item>
        <el-form-item label="分组">
          <el-input v-model="form.group_name" placeholder="如：香港节点，可留空" />
        </el-form-item>
        <el-form-item label="账单">
          <el-input v-model="form.bill" placeholder="如：$5/月，可留空" />
        </el-form-item>
        <el-form-item label="到期日期">
          <el-date-picker
            v-model="form.expire_date"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="可留空"
            class="!w-full"
          />
        </el-form-item>
        <el-form-item label="流量重置日">
          <el-input-number v-model="form.traffic_reset_day" :min="1" :max="31" />
          <span class="ml-2 text-sm text-brand-200/50">号</span>
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number v-model="form.sort_order" :min="0" :max="9999" />
        </el-form-item>
        <el-form-item label="隐藏">
          <el-switch v-model="form.hidden" />
        </el-form-item>
        <el-form-item label="告警">
          <el-switch v-model="form.alert_enabled" />
        </el-form-item>
        <el-form-item label="通知渠道">
          <el-select v-model="form.channel_ids" multiple clearable placeholder="不选=所有启用渠道" class="!w-full">
            <el-option v-for="ch in channels" :key="ch.id" :label="ch.name" :value="ch.id" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialog = false">取消</el-button>
        <el-button type="primary" @click="save">保存</el-button>
      </template>
    </el-dialog>

    <!-- 安装命令 -->
    <el-dialog v-model="installDialog" title="安装 Agent" width="620px">
      <div v-if="installInfo" class="space-y-3 text-sm">
        <div>
          <div class="text-xs text-brand-200/40">上报地址</div>
          <div class="mt-1 break-all rounded-lg bg-white/[0.04] px-3 py-2 text-brand-100/80">{{ installInfo.report_url }}</div>
        </div>
        <div>
          <div class="text-xs text-brand-200/40">服务器 Token</div>
          <div class="mt-1 flex items-center gap-2">
            <span class="min-w-0 flex-1 break-all rounded-lg bg-white/[0.04] px-3 py-2">{{ installInfo.token }}</span>
            <el-button size="small" @click="copy(installInfo.token)">复制</el-button>
          </div>
        </div>
        <div>
          <div class="text-xs text-brand-200/40">在服务器上以 root 执行</div>
          <el-input
            type="textarea"
            :rows="4"
            readonly
            :model-value="installInfo.command"
            class="mt-1"
          />
          <el-button size="small" type="primary" class="mt-2" @click="copy(installInfo.command)">复制安装命令</el-button>
        </div>
        <div class="text-xs text-brand-200/40">
          适用于 Debian / Ubuntu 等带 systemd 的 Linux；Agent 默认每 60 秒上报一次。
        </div>
      </div>
      <template #footer>
        <el-button @click="rotate">重置 Token</el-button>
        <el-button @click="installDialog = false">关闭</el-button>
      </template>
    </el-dialog>

    <!-- 历史曲线 -->
    <el-dialog v-model="historyDialog" :title="`历史曲线 · ${historyServer?.name || ''}`" width="720px">
      <ServerHistoryChart
        v-if="historyServer"
        :api-base="`/api/admin/servers/${historyServer.id}/history`"
        :visible="historyDialog"
      />
      <template #footer>
        <el-button @click="historyDialog = false">关闭</el-button>
      </template>
    </el-dialog>
  </el-card>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Search, Refresh, EditPen, CopyDocument, Delete, Monitor, Grid, List, TrendCharts } from '@element-plus/icons-vue'
import { api } from '../../api.js'
import ServerMetricCard from '../../components/ServerMetricCard.vue'
import ServerHistoryChart from '../../components/ServerHistoryChart.vue'

const LIST_COLS = [
  { key: 'server', label: '服务器', width: 220 },
  { key: 'status', label: '状态', width: 72 },
  { key: 'cpu', label: 'CPU', width: 86 },
  { key: 'mem', label: '内存', width: 140 },
  { key: 'disk', label: '硬盘', width: 140 },
  { key: 'traffic', label: '累计流量', width: 150 },
  { key: 'ping', label: '三网延迟', width: 190 },
  { key: 'agent', label: 'Agent', width: 90 },
  { key: 'os', label: '系统', width: 190 },
  { key: 'group', label: '分组', width: 110 },
  { key: 'bill', label: '账单', width: 100 },
  { key: 'last', label: '最后上报', width: 150 },
  { key: 'actions', label: '操作', width: 160 }
]
const colStyle = (col) => {
  const w = typeof col === 'string' ? (LIST_COLS.find((c) => c.key === col)?.width || 100) : col.width
  return { width: `${w}px`, flex: `0 0 ${w}px` }
}

const rawList = ref([])
const channels = ref([])
const q = ref('')
const filter = ref('')
const group = ref('')
const sortKey = ref('name')
const sortOrder = ref('asc')
const view = ref(localStorage.getItem('sb:servers-view') === 'list' ? 'list' : 'grid')
const loading = ref(false)
const checking = ref(false)
const dialog = ref(false)
const installDialog = ref(false)
const installInfo = ref(null)
const historyDialog = ref(false)
const historyServer = ref(null)
let refreshTimer = null

const stats = computed(() => ({
  total: rawList.value.length,
  online: rawList.value.filter((x) => x.online).length,
  groups: new Set(rawList.value.map((x) => x.group_name).filter(Boolean)).size,
  hidden: rawList.value.filter((x) => x.hidden).length
}))

const groups = computed(() =>
  [...new Set(rawList.value.map((x) => x.group_name).filter(Boolean))].sort((a, b) =>
    String(a).localeCompare(String(b), 'zh-CN')
  )
)

const list = computed(() => {
  const dir = sortOrder.value === 'desc' ? -1 : 1
  return rawList.value
    .filter((row) => {
      if (filter.value === 'online' && !row.online) return false
      if (filter.value === 'offline' && row.online) return false
      if (group.value && row.group_name !== group.value) return false
      if (q.value) {
        const kw = q.value.toLowerCase()
        const text = [row.name, row.ip, row.region, row.group_name].filter(Boolean).join(' ').toLowerCase()
        if (!text.includes(kw)) return false
      }
      return true
    })
    .sort((a, b) => {
      if (sortKey.value === 'status') {
        return ((a.online ? 1 : 0) - (b.online ? 1 : 0)) * dir || a.id - b.id
      }
      return String(a.name).localeCompare(String(b.name), 'zh-CN') * dir
    })
})

const emptyForm = () => ({
  id: null,
  name: '',
  flag: '',
  region: '',
  ip: '',
  group_name: '',
  bill: '',
  expire_date: '',
  traffic_reset_day: 1,
  sort_order: 0,
  hidden: false,
  alert_enabled: true,
  channel_ids: []
})
const form = ref(emptyForm())

watch(view, (v) => localStorage.setItem('sb:servers-view', v))

function fmtSize(b) {
  const n = Number(b) || 0
  if (n < 1048576) return `${(n / 1024).toFixed(0)}K`
  if (n < 1073741824) return `${(n / 1048576).toFixed(1)}M`
  if (n < 1099511627776) return `${(n / 1073741824).toFixed(1)}G`
  return `${(n / 1099511627776).toFixed(2)}T`
}

function systemText(row) {
  return [row.os, row.arch].filter(Boolean).join(' / ') || '—'
}

function lastSeenText(row) {
  if (!row.last_seen) return '从未上报'
  const d = new Date(Number(row.last_seen) * 1000)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function flagText(row) {
  const f = String(row.flag || '').trim()
  if (!f) return '🏳️'
  if (/^[a-zA-Z]{2}$/.test(f)) {
    return String.fromCodePoint(
      ...f
        .toUpperCase()
        .split('')
        .map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)
    )
  }
  return f
}

function hasPing(row) {
  const m = row.metrics || {}
  return m.ping_unicom != null || m.ping_telecom != null || m.ping_mobile != null
}

function pingShort(v) {
  return v == null ? '—' : `${Math.round(v)}ms`
}

function openHistory(row) {
  historyServer.value = row
  historyDialog.value = true
}

async function load() {
  loading.value = true
  try {
    rawList.value = await api.get('/api/admin/servers')
  } finally {
    loading.value = false
  }
}

async function loadChannels() {
  try {
    channels.value = (await api.get('/api/admin/channels')).filter((c) => c.enabled)
  } catch {
    channels.value = []
  }
}

function openCreate() {
  form.value = emptyForm()
  dialog.value = true
}

function openEdit(row) {
  form.value = {
    ...emptyForm(),
    id: row.id,
    name: row.name,
    flag: row.flag,
    region: row.region,
    ip: row.ip,
    group_name: row.group_name,
    bill: row.bill,
    expire_date: row.expire_date || '',
    traffic_reset_day: row.traffic_reset_day || 1,
    sort_order: row.sort_order || 0,
    hidden: !!row.hidden,
    alert_enabled: !!row.alert_enabled,
    channel_ids: row.channel_ids
      ? String(row.channel_ids)
          .split(',')
          .map(Number)
          .filter(Boolean)
      : []
  }
  dialog.value = true
}

async function save() {
  if (!form.value.name.trim()) return ElMessage.warning('请填写服务器名称')
  const payload = {
    name: form.value.name,
    flag: form.value.flag,
    region: form.value.region,
    ip: form.value.ip,
    group_name: form.value.group_name,
    bill: form.value.bill,
    expire_date: form.value.expire_date,
    traffic_reset_day: form.value.traffic_reset_day,
    sort_order: form.value.sort_order,
    hidden: form.value.hidden,
    alert_enabled: form.value.alert_enabled,
    channel_ids: form.value.channel_ids
  }

  let newId = null
  if (form.value.id) {
    await api.put(`/api/admin/servers/${form.value.id}`, payload)
  } else {
    const r = await api.post('/api/admin/servers', payload)
    newId = r.id
  }
  ElMessage.success('已保存')
  dialog.value = false
  await load()
  if (newId) openInstall(rawList.value.find((x) => x.id === newId) || { id: newId, name: form.value.name })
}

async function duplicate(row) {
  await api.post(`/api/admin/servers/${row.id}/duplicate`)
  ElMessage.success('已复制，请为新节点安装 Agent')
  load()
}

async function remove(row) {
  await ElMessageBox.confirm(`确定删除「${row.name}」？该服务器的历史指标也会被删除。`, '提示', {
    type: 'warning'
  })
  await api.del(`/api/admin/servers/${row.id}`)
  ElMessage.success('已删除')
  load()
}

async function openInstall(row) {
  const data = await api.get(`/api/admin/servers/${row.id}/install`)
  installInfo.value = { ...data, id: row.id, name: row.name }
  installDialog.value = true
}

async function rotate() {
  if (!installInfo.value) return
  await ElMessageBox.confirm('重置后旧 Agent 会立即停止上报，需要重新安装或更新配置，确定继续？', '提示', {
    type: 'warning'
  })
  const r = await api.post(`/api/admin/servers/${installInfo.value.id}/rotate-token`)
  installInfo.value.token = r.token
  installInfo.value.command = installInfo.value.command.replace(
    /--token\s+\S+/,
    `--token ${r.token}`
  )
  ElMessage.success('Token 已重置')
  load()
}

async function checkNow() {
  checking.value = true
  try {
    const r = await api.post('/api/admin/servers/check')
    ElMessage({
      type: r.alerts ? 'warning' : 'success',
      message: `检查完成：在线 ${r.online} 个，离线 ${r.offline} 个，发送告警 ${r.alerts} 条`
    })
    load()
  } finally {
    checking.value = false
  }
}

async function copy(text) {
  const value = String(text || '')
  if (!value) return
  try {
    await navigator.clipboard.writeText(value)
    ElMessage.success('已复制')
  } catch {
    const ta = document.createElement('textarea')
    ta.value = value
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    document.body.removeChild(ta)
    ElMessage.success('已复制')
  }
}

onMounted(async () => {
  await Promise.all([load(), loadChannels()])
  // 每 5 分钟自动刷新最新指标（与低频上报配合，减少共享账户读行消耗）
  refreshTimer = setInterval(() => {
    if (!loading.value && !dialog.value && !historyDialog.value) load()
  }, 300000)
})

onUnmounted(() => {
  if (refreshTimer) clearInterval(refreshTimer)
})
</script>

<style scoped>
.server-list-scroll {
  overflow-x: auto;
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 10px;
}
.server-list-inner {
  min-width: max-content;
}
.server-list-row {
  display: flex;
  align-items: stretch;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
}
.server-list-row:last-child {
  border-bottom: none;
}
.server-list-head {
  background: rgba(255, 255, 255, 0.03);
}
.server-list-data {
  transition: background-color 0.15s ease;
}
.server-list-data:hover {
  background: rgba(255, 255, 255, 0.03);
}
.server-list-cell {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  padding: 8px 10px;
  min-height: 46px;
  overflow: hidden;
  font-size: 12px;
}
</style>
