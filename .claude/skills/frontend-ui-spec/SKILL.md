---
name: frontend-ui-spec
description: 开发 Vue 3 + Element Plus 后台管理页面时使用。覆盖页面骨架、弹窗、按钮、表单、筛选栏、表格、分页、空态、查询竞态、主题变量与注释规范。触发词：前端页面开发规范、前端开发规范、前端规范。
---

# Vue 3 + Element Plus 后台页面开发规范

> 适用于后台管理类列表 / 表单 / 详情页。写法与业务无关，换项目只需替换主题变量名与组件前缀。

## 组件来源

- 若项目对 Element Plus 做了二次封装（下文统称 adapter），页面必须统一使用 adapter 组件，不直接 `import { ElXxx } from 'element-plus'`。
- 不用 `:deep()` 或在非 scoped 样式中重写 adapter 组件内部样式；确有需要时在文档中记录原因。
- 内边距的唯一来源是页面根容器外的布局容器（如 `#app`）；页面根容器 `padding: 0; margin: 0`，子块间距用 `gap`。

## 页面骨架

```scss
.page-root {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 900px;
  box-sizing: border-box;
  padding: 15px;
  // 卡片式布局用灰底变量，整体式布局用页面底色变量
  background: var(--frame-main-background);
  color: var(--frame-main-color);
}
```

- 布局用 `display: flex` 或 `display: grid`；**flex 容器内子元素间距用 `gap`，不用 `margin`**。
- 所有颜色走主题变量（下方变量名是示例，替换为项目 `themes/` 下的变量），**禁止硬编码色值**，黑白主题都要正常。
- 字号档位：提示 12px、正文 14px、标题 16px / 18px。

## 弹窗

```html
<el-dialog v-model="dialogVisible" width="640px" :close-on-click-modal="false" :destroy-on-close="true">
  <template #header>
    <div class="dialog-header">
      <span class="dialog-header-title">标题</span>
    </div>
  </template>
  <div class="dialog-body"><!-- 表单 / 详情 --></div>
  <template #footer>
    <div class="dialog-footer">
      <el-button plain @click="dialogVisible = false">取消</el-button>
      <el-button type="primary" :loading="submitLoading" @click="handleSubmit">确认</el-button>
    </div>
  </template>
</el-dialog>
```

- 垂直居中（`align-center` 或全局配置），不写 `top="5vh"` 这类贴边值。
- 头部 / 底部 `padding: 0`；标题靠左、顶对齐、无图标，走 `#header` 插槽；禁用 `center` 属性。
- footer 按钮靠右下角：`display: flex; justify-content: flex-end`。
- 滚动只发生在 `.el-dialog__body`。

## 按钮

- 同区域 ≥ 2 个按钮分主次：主操作 `type="primary"`，危险操作 `type="danger"`，次要操作（取消 / 关闭 / 重置 / 返回）`plain`。
- 弹窗 footer 文案统一「取消」(plain) /「确认」(primary)；不要用「提交并保存」「确定」这类同义不同词的写法。
- 删除必须二次确认（`ElMessageBox.confirm`，`type: 'warning'`），触发按钮用危险色。
- 相邻按钮间距交给组件库自带的 `.el-button + .el-button`，纯按钮容器不再额外加 `gap`。

## 表单

- 高度统一 32px。
- 搜索栏 / 筛选栏内的控件限宽：下拉 148px、输入 260px、短输入 120px。
- 搜索栏以外的表单控件（弹窗表单、页面内表单、行内编辑）**不写固定像素宽**，由栅格或容器撑满；日期选择器需要撑满时用 `width: 100%`。
- 布局：`el-row :gutter="20"` + `el-col :span="12"`（两列）/ `:span="24"`（整行）；弹窗内也强制 `label-position="top"`，不用 `label-width` 左右布局。
- 间距：`el-row { margin-bottom: 16px }`（末行 0），label 下 8px，`.el-form-item { margin-bottom: 0 }`。

## 筛选栏

- 单行 flex、`flex-wrap: nowrap`、`gap: 12px`；筛选项不写 label，用 `placeholder` 提示。
- 查询在左（`primary` + `Search` 图标 + 文字），重置在右（`plain`、无图标），新增 / 导出用 `margin-left: auto` 推到最右。
- 宽度：input 200px、select 140~160px、时间范围 360px。
- 范围型日期选择器加 `flex: none`（否则被 `flex-grow` 撑满）；`datetimerange` 必须加 `:default-time="['00:00:00', '23:59:59']"`，否则漏查结束日当天数据。

## 分页

- `:page-sizes="[20, 50, 100]"`，默认 `pageSize = 20`。
- `layout="sizes, prev, pager, next, jumper, total"`（total 在最后）。
- 分页组件在 footer 容器中水平居中。

## 查询防重与竞态

列表页必须同时处理「重复点击」和「响应乱序」，三层一起用：

1. **按钮与分页**：查询按钮 `:loading="loading"`，重置与分页 `:disabled="loading"`。只把 `v-loading` 绑在表格上不够——遮罩盖不住筛选栏按钮。
2. **入口守卫**：所有会触发查询的 handler 第一行 `if (loading.value) return`，且必须在修改页码 / 筛选状态**之前**返回。
3. **响应序号**：请求函数自增序号（latest-response-wins），只让最后一次请求的响应落地；`catch` / `finally` 同样要判断。

```ts
const loading = ref(false)
let fetchSeq = 0

async function fetchList() {
  const seq = ++fetchSeq
  loading.value = true
  try {
    const res = await api.getXxxList({ ...filters, pageNo: pageNo.value, pageSize: pageSize.value })
    if (seq !== fetchSeq) return
    if (res.data?.succeeded) {
      rows.value = res.data.data?.rows || []
      total.value = res.data.data?.totalCount || 0
    }
  } catch (error) {
    if (seq !== fetchSeq) return
    ElMessage.error(t('加载失败'))
  } finally {
    if (seq === fetchSeq) loading.value = false
  }
}

function handleQuery() {
  if (loading.value) return
  pageNo.value = 1
  void fetchList()
}
```

- 筛选条件变化即自动查询的控件（状态下拉、日期、看板卡片）用 `debounce(fn, 300)` 合并连续操作，不要用 loading 守卫挡掉连续选择。
- 弹窗提交按钮统一 `:loading="submitLoading"`，提交 handler 入口同样先 `if (submitLoading.value) return`。

## 表格

- 不写死 `el-table` 高度（弹窗内除外）；高度由视口和 flex 链路决定。
- 列宽要铺满表格：展示型列用 `min-width` 吸收剩余宽度，序号 / 短时间 / 操作等窄列用固定 `width`；不要所有列都写死 `width`。
- 页面根容器不出现横向滚动条；只有列内容确实挤不下时才允许表格内部局部横向滚动。
- `show-overflow-tooltip` 会写偏大的内联宽度，造成几像素的"假溢出"横向条，用 `.el-table .cell.el-tooltip { width: auto !important; }` 处理。
- 不要用 `display: none` / `overflow-x: hidden` 遮横向滚动条；验证标准是 `.el-table__body-wrapper .el-scrollbar__wrap` 的 `scrollWidth === clientWidth`。

## 空态与状态标签

- 空数据统一 `.noDataTips`，文案「暂无相关内容」；所有列表 / 表格 / 表单空态都要有，不用 `el-empty` 或自绘空态。
- `loading` 时空态加 `v-if="!loading"`，避免加载中闪现空态。
- 状态列必须用颜色区分，样式以项目统一的 `.status-tag` 为基准，不另造变体。
- 状态色走变量：成功 / 警告 / 危险 / 中性各用一个主题变量。

## 其它约定

- **滚动条**：用 `overflow-y: auto`，不自定义滚动条样式；全局样式统一。
- **消息提示**：`ElMessage`，文案优先后端返回的 message，否则走 i18n。
- **loading**：`v-loading`，在 `finally` 里复位。
- **上传**：走项目统一的上传组件 / 接口，不把 base64 放进请求体；图片预览用 `el-image` + `preview-teleported`。
- **GET 参数**：扁平对象直接进 query，不整体套一层 `params`。
- **Tab / 树 / 图表**：颜色全部走主题变量；文案走 i18n。
- **注释**：模板里只标布局结构，不写业务逻辑注释；JS 与样式里的注释尽量精简。

## 完成前自检

- [ ] 没有硬编码颜色，黑白主题下都正常
- [ ] 列表有空态、loading 期间不闪空态
- [ ] 查询按钮 loading、入口守卫、响应序号三层齐全
- [ ] 所有列宽之和能撑满表格，无假溢出横向条
- [ ] 弹窗三段式、按钮分主次、删除有二次确认
