<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import UiIcon from './UiIcon.vue'

const environments = {
  cloud: {
    label: '公网演示', gateway: 'Cloudflare Workers', api: 'Render · Spring Boot', database: 'TiDB',
    gatewayDetail: 'Worker 发布 Vue 和授权图片，将同源 /api 请求转发到 Render。登录会话和 CSRF 仍由 Spring Security 校验。',
    databaseDetail: 'TiDB 保存兼容迁移后的业务数据。Spring Boot 使用验证 TLS 的 JDBC 连接，公开查询和审核写入使用不同数据库权限。',
  },
  local: {
    label: '本地完整部署', gateway: 'Nginx', api: 'Spring Boot', database: 'MySQL 8',
    gatewayDetail: 'Nginx 在 Docker Compose 中提供 Vue 和本地媒体，并将 /api 转发给 Spring Boot。',
    databaseDetail: 'MySQL 保存目录、来源版本、观测和审核历史。Flyway 管理结构变更，数据库卷负责持久化。',
  },
} as const

const environment = ref<keyof typeof environments>(
  ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) ? 'local' : 'cloud',
)
const architecture = computed(() => environments[environment.value])

const nodes = computed(() => [
  { id: 'api', label: architecture.value.api, role: '领域服务', icon: 'shield', x: 50, y: 46,
    detail: 'Java 21 和 Spring Boot 提供 REST API。查询先经过身份和发布规则，再由 MyBatis 或 JDBC 读取相应数据。',
    reason: '把权限与公开规则放在服务端，图鉴、图谱和研究助手才能共享一致的查询边界。' },
  { id: 'gateway', label: architecture.value.gateway, role: '访问入口', icon: 'network', x: 50, y: 15,
    detail: architecture.value.gatewayDetail,
    reason: '页面和 API 共用域名，浏览器可以沿用同一套会话和 CSRF 机制。' },
  { id: 'vue', label: 'Vue 3 + TypeScript', role: '页面交互', icon: 'leaf', x: 20, y: 29,
    detail: 'Vite 构建页面，Vue Router 和 Pinia 管理路由及状态。浏览器请求 API，取得真实目录和来源，并单独读取静态授权图片。',
    reason: '让搜索、详情和研究工具独立加载。某个资料接口暂未响应时，页面仍能展示已取得的内容。' },
  { id: 'database', label: architecture.value.database, role: '关系存储', icon: 'database', x: 80, y: 29,
    detail: architecture.value.databaseDetail,
    reason: '同一条记录可以保留植物标识、来源版本和样本关系，支持精确查询和回溯。' },
  { id: 'evidence', label: 'Evidence Lineage', role: '证据与审核', icon: 'check', x: 83, y: 64,
    detail: '通过来源版本、文件摘要、页码或行列定位追踪记录。候选、公开来源记录和人工核验事实分别标记。',
    reason: '用户可以核查一项内容来自哪里，管理员也能明确审核的是哪条记录及哪个来源版本。' },
  { id: 'pipeline', label: 'Python 数据管线', role: '清洗与入库', icon: 'spark', x: 61, y: 84,
    detail: '核验文件哈希并记录版本，按分类、形态和脂质研究三条管线解析。保留原始字段、单位、样本边界与无法匹配的记录。',
    reason: '让不同来源进入可比较、可追溯的结构。含油率、脂肪酸组成与营养含量保持各自计量基础。' },
  { id: 'sources', label: '植物资料采集', role: '原始来源', icon: 'book', x: 30, y: 81,
    detail: 'SP2000 2022 和 iFlora 补充中文名称。WFO、GBIF、NHM 与 Flora of China 提供分类或形态线索。课程 PDF、论文和 USDA 提供不同类型的研究记录。',
    reason: '来源决定能展示什么。精确匹配的名称可用于搜索，保留定位的性状和样本可供追溯；图片另按物种身份和许可筛选。' },
  { id: 'tools', label: '图谱与科研工具', role: '查询结果呈现', icon: 'chart', x: 17, y: 58,
    detail: 'Cytoscape.js 按需展示真实关系，ECharts 绘制可用样本数据。研究助手调用只读领域工具，附上来源或说明资料不足。',
    reason: '同一批数据既能用于查植物，也能探索分类、证据和可比较的研究记录。' },
] as const)
type NodeId = typeof nodes.value[number]['id']

const relations = [
  { from: 'vue', to: 'gateway', label: '浏览器发出同源请求' },
  { from: 'gateway', to: 'api', label: '转发 /api 至 Spring Boot' },
  { from: 'api', to: 'database', label: '按权限查询目录与研究记录' },
  { from: 'sources', to: 'pipeline', label: '原文件、工作簿和来源定位进入处理流程' },
  { from: 'pipeline', to: 'database', label: '保存标准化记录、样本和来源版本' },
  { from: 'database', to: 'evidence', label: '关联证据定位与审核事件' },
  { from: 'evidence', to: 'api', label: '提供来源定位与公开状态' },
  { from: 'api', to: 'tools', label: '按需提供关系、样本或只读检索结果' },
  { from: 'tools', to: 'vue', label: '在 Vue 页面呈现图谱、图表和引用' },
] as const satisfies readonly { from: NodeId; to: NodeId; label: string }[]

const selected = ref<NodeId>('api')
const current = computed(() => nodes.value.find(node => node.id === selected.value)!)
const currentRelations = computed(() => relations.filter(edge => edge.from === selected.value || edge.to === selected.value))
const nameById = computed(() => Object.fromEntries(nodes.value.map(node => [node.id, node.label])))
const lines = computed(() => relations.map(edge => {
  const start = nodes.value.find(node => node.id === edge.from)!
  const end = nodes.value.find(node => node.id === edge.to)!
  const dx = end.x - start.x
  const dy = (end.y - start.y) * 0.66
  return {
    ...edge,
    style: {
      left: `${start.x}%`, top: `${start.y}%`, width: `${Math.hypot(dx, dy)}%`,
      transform: `rotate(${Math.atan2(dy, dx)}rad)`,
    },
  }
}))
</script>

<template>
  <section class="tech-galaxy" aria-labelledby="tech-galaxy-title">
    <header class="galaxy-heading">
      <div>
        <h3 id="tech-galaxy-title">技术星系</h3>
        <p>从植物资料出发，沿连线看它如何成为可以检索和追溯的记录。</p>
      </div>
      <fieldset class="galaxy-environments">
        <legend>部署环境</legend>
        <label v-for="(item, key) in environments" :key="key">
          <input v-model="environment" type="radio" name="architecture-environment" :value="key">
          {{ item.label }}
        </label>
      </fieldset>
    </header>
    <div class="galaxy-layout">
      <div class="galaxy-canvas" aria-label="技术关联节点">
        <div class="galaxy-orbits" aria-hidden="true"><i></i><i></i><i></i></div>
        <span v-for="line in lines" :key="`${line.from}-${line.to}`" aria-hidden="true"
          class="galaxy-line" :class="{ 'is-linked': line.from === selected || line.to === selected }"
          :style="line.style"></span>
        <button v-for="node in nodes" :key="node.id" type="button" class="galaxy-node"
          :class="{ 'is-hub': node.id === 'api', 'is-data': ['sources', 'pipeline', 'database', 'evidence'].includes(node.id) }"
          :style="{ '--x': `${node.x}%`, '--y': `${node.y}%` }" :aria-pressed="node.id === selected"
          @click="selected = node.id">
          <UiIcon :name="node.icon" :size="19"/>
          <span><small>{{ node.role }}</small><strong>{{ node.label }}</strong></span>
        </button>
      </div>
      <div class="galaxy-detail" aria-live="polite" aria-atomic="true">
        <p class="galaxy-role">{{ current.role }}</p>
        <h4>{{ current.label }}</h4>
        <p>{{ current.detail }}</p>
        <h5>为什么这样做</h5>
        <p>{{ current.reason }}</p>
        <h5>这一步和谁相连</h5>
        <ul>
          <li v-for="edge in currentRelations" :key="`${edge.from}-${edge.to}`">
            <strong>{{ nameById[edge.from] }} → {{ nameById[edge.to] }}</strong>
            <span>{{ edge.label }}</span>
          </li>
        </ul>
      </div>
    </div>
    <footer class="galaxy-example">
      <div><strong>沿着向日葵走一遍</strong><p>先搜中文名，进入详情展开「知识的来处」，再到图谱查看这条记录的分类与来源关系。</p></div>
      <RouterLink class="technology-secondary-link" to="/plants/26923#sources">查看向日葵的来源 <UiIcon name="arrow" :size="16"/></RouterLink>
      <a class="technology-secondary-link" href="#sources">查看数据来源</a>
    </footer>
  </section>
</template>

<style scoped src="../styles/technology-galaxy.css"></style>
