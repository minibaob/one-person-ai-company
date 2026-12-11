# 团队协作模块

从管理空间提取工作群、任务讨论串、协作者、求助、转交和时间线的行为，移植为无依赖的 JavaScript 示例。所有演示成员、任务和编号均为虚构。管理空间的完整界面和验收记账流程见[运营流程](../WORKFLOW.md)，本目录演示其中的协作功能及工位忙闲状态。

## 本地运行

在本目录运行 `python3 -m http.server 8000 --bind localhost`，在浏览器打开本机 8000 端口的首页。切换为写手，在工作群 @ 调研员，随后在示例任务中发出求助。切换为调研员接受请求，观察协作者、忙闲和时间线的变化。转交也可按相同方式演示，接受后原任务继续使用原编号。数据保存在当前页面内存中，重新加载会重置。

## 数据与动作

[model.mjs](model.mjs) 定义成员、任务、协作关系、消息、请求和时间线。任务编号为空的消息进入工作群，带任务编号的消息进入对应讨论串。提及用成员编号关联，界面渲染角色名。进行中任务的负责人或协作者显示为忙。请求保存发起时的负责人，避免过时的转交覆盖后来发生的变更。

[actions.mjs](actions.mjs) 提供 `read()` 和 `dispatch(actorId, action)`。动作成功返回新快照，失败抛出错误并保留原状态。

| 动作 | 输入字段（除 type 外） | 效果 |
| --- | --- | --- |
| `postMessage` | body、mentionIds、可选 taskId | 写入工作群或任务讨论串 |
| `addCollaborator` / `removeCollaborator` | taskId、memberId | 当前负责人或大主管管理协作关系，并记录实际变动 |
| `requestCollaboration` | taskId、kind、toMemberId、note | 负责人或大主管发起 help 或 transfer，协作者可发起 help，请求进入待处理并记入时间线 |
| `decideRequest` | requestId、decision | 接收人 accept 或 decline，发起人 cancel。接受求助添加帮手，接受转交换负责人，各决定写入时间线 |

[components.mjs](components.mjs) 提供消息编辑器、讨论串、协作面板及工作空间挂载函数。[index.html](index.html) 将组件连接到本地动作，操作成功立即更新，并每 15 秒刷新。表单聚焦时定时更新工位，保留输入内容。

接入共享管理空间时，由服务端从登录会话取得动作人身份，并按空间和任务检查读写权限。将请求状态、负责人或协作者变更及时间线事件放入同一数据库事务。示例的身份切换用于演示不同角色，存储适配器应由实际管理空间提供。
