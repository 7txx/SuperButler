<template>
  <div class="relative min-h-screen">
    <!-- 星空背景 -->
    <div class="starfield">
      <span
        v-for="s in stars"
        :key="s.id"
        class="star"
        :style="{
          left: s.x + '%',
          top: s.y + '%',
          width: s.r + 'px',
          height: s.r + 'px',
          '--dur': s.dur + 's',
          '--delay': s.delay + 's'
        }"
      />
    </div>

    <!-- 顶栏 -->
    <header class="relative z-20 flex h-16 items-center justify-between gap-3 border-b border-brand-500/15 px-4 glass md:px-6">
      <div class="flex items-center gap-3">
        <router-link to="/" class="flex items-center gap-2.5">
          <img v-if="logoUrl" :src="logoUrl" alt="logo" class="h-9 w-9 rounded-lg object-cover" />
          <div v-else class="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-brand-800 text-lg shadow-glow">
            <el-icon><Monitor /></el-icon>
          </div>
          <div>
            <div class="text-base font-semibold text-white">{{ site.title || '超级管家' }} · 服务器状态</div>
            <div v-if="site.subtitle" class="text-xs text-brand-200/60">{{ site.subtitle }}</div>
          </div>
        </router-link>
      </div>
      <div class="flex items-center gap-2">
        <el-button circle size="small" :icon="Refresh" @click="load" />
        <router-link to="/" class="text-sm text-brand-200/70 hover:text-white">导航</router-link>
        <router-link to="/admin" class="text-sm text-brand-200/70 hover:text-white">管理</router-link>
      </div>
    </header>

    <!-- 主体 -->
    <main class="relative z-10 mx-auto max-w-7xl px-4 py-6 md:px-6">
      <div class="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2 text-xs">
          <span class="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-brand-200/70">
            节点总数 <b class="ml-1 text-sm text-white">{{ servers.length }}</b>
          </span>
          <span class="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-brand-200/70">
            在线 <b class="ml-1 text-sm text-emerald-400">{{ onlineCount }}</b>
            <span class="text-brand-200/30">/</span>
            <b class="text-sm text-white">{{ servers.length }}</b>
          </span>
          <span class="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-brand-200/70">
            最后刷新 <b class="ml-1 font-medium text-white">{{ refreshedText }}</b>
          </span>
        </div>
      </div>

      <div v-if="closed" class="rounded-xl border border-white/10 bg-white/[0.03] py-16 text-center">
        <div class="text-base text-white">公开状态页已关闭</div>
        <div class="mt-2 text-sm text-brand-200/50">可在管理后台「系统设置」中开启</div>
      </div>

      <div v-else v-loading="loading" class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <ServerMetricCard
          v-for="row in servers"
          :key="row.id"
          :row="row"
          @detail="openHistory"
        />
      </div>

      <div v-if="!closed && !loading && !servers.length" class="rounded-xl border border-white/10 bg-white/[0.03] py-16 text-center text-sm text-brand-200/50">
        暂无公开节点
      </div>

      <div class="mt-8 text-center text-xs text-brand-200/30">
        数据每 60 秒更新 · 点击卡片「曲线」查看历史指标
      </div>
    </main>

    <!-- 历史曲线 -->
    <el-dialog v-model="historyDialog" :title="`历史曲线 · ${historyServer?.name || ''}`" width="720px">
      <ServerHistoryChart
        v-if="historyServer"
        :api-base="`/api/public/servers/${historyServer.id}/history`"
        :visible="historyDialog"
      />
      <template #footer>
        <el-button @click="historyDialog = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { Refresh, Monitor } from '@element-plus/icons-vue'
import { api } from '../api.js'
import ServerMetricCard from '../components/ServerMetricCard.vue'
import ServerHistoryChart from '../components/ServerHistoryChart.vue'

const site = ref({ title: '超级管家', subtitle: '' })
const servers = ref([])
const closed = ref(false)
const loading = ref(false)
const refreshedAt = ref(null)
const historyDialog = ref(false)
const historyServer = ref(null)
let timer = null

const stars = Array.from({ length: 45 }, (_, i) => ({
  id: i,
  x: (i * 37.3) % 100,
  y: (i * 61.7) % 100,
  r: i % 5 === 0 ? 2 : 1,
  dur: 2 + (i % 4),
  delay: (i % 7) * 0.4
}))

const logoUrl = computed(() => `/api/public/logo?v=${site.value.logo_version || '0'}`)
const onlineCount = computed(() => servers.value.filter((x) => x.online).length)
const refreshedText = computed(() => {
  if (!refreshedAt.value) return '—'
  const d = new Date(refreshedAt.value)
  const pad = (n) => String(n).padStart(2, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
})

async function load() {
  loading.value = true
  try {
    const data = await api.get('/api/public/servers')
    closed.value = !data.enabled
    servers.value = data.servers || []
    refreshedAt.value = new Date()
  } catch {
    servers.value = []
  } finally {
    loading.value = false
  }
}

function openHistory(row) {
  historyServer.value = row
  historyDialog.value = true
}

onMounted(async () => {
  try {
    const s = await api.get('/api/public/site')
    site.value = { ...site.value, ...s }
  } catch {}
  await load()
  timer = setInterval(load, 300000)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})
</script>
