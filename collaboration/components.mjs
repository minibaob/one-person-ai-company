import { isBusy } from './model.mjs'

function element(tag, text, ...children) {
  const node = document.createElement(tag)
  if (text) node.textContent = text
  node.append(...children)
  return node
}

function select(items, label) {
  const field = element('select', '')
  field.setAttribute('aria-label', label)
  for (const { id, name } of items) field.add(new Option(name, id))
  return field
}

function button(label, action) {
  const control = element('button', label)
  control.type = 'button'
  control.onclick = action
  return control
}

export function messageComposer(state, taskId, send) {
  const form = element('form', '')
  const body = element('textarea', '')
  body.required = true
  body.maxLength = 2000
  body.setAttribute('aria-label', '消息')
  const mentions = select(state.members, '@ 提及（可多选）')
  mentions.multiple = true
  const submit = element('button', '发送')
  form.append(body, element('label', '@ 提及（可多选）', mentions), submit)
  form.onsubmit = event => {
    event.preventDefault()
    send({
      type: 'postMessage', taskId, body: body.value,
      mentionIds: Array.from(mentions.selectedOptions, option => option.value),
    })
  }
  return form
}

export function messageThread(state, taskId) {
  const list = element('ul', '')
  const name = id => state.members.find(member => member.id === id)?.name ?? '成员'
  for (const message of state.messages.filter(item => item.taskId === taskId)) {
    const mentions = message.mentionIds.map(id => '@' + name(id)).join(' ')
    list.append(element('li', `${name(message.authorId)}　${mentions}　${message.body}`))
  }
  return list
}

export function collaborationPanel(state, task, actorId, send) {
  const panel = element('section', '', element('h3', '协作者与请求'))
  const actor = state.members.find(member => member.id === actorId)
  const name = id => state.members.find(member => member.id === id)?.name ?? '成员'
  const manages = actor.role === '大主管' || task.assigneeId === actorId
  const links = state.collaborators.filter(link => link.taskId === task.id)
  for (const link of links) {
    const row = element('p', name(link.memberId) + (link.role === 'helper' ? '（帮忙中）' : ''))
    if (manages && task.status !== 'done') row.append(button('移除', () =>
      send({ type: 'removeCollaborator', taskId: task.id, memberId: link.memberId })))
    panel.append(row)
  }

  const candidates = state.members.filter(member =>
    member.role !== '老板' && member.id !== actorId && member.id !== task.assigneeId)
  if (task.status !== 'done' && candidates.length && (manages || links.some(link => link.memberId === actorId))) {
    const target = select(candidates, '接收人')
    const note = element('input', '')
    note.maxLength = 500
    note.setAttribute('aria-label', '请求说明')
    const ask = kind => send({
      type: 'requestCollaboration', taskId: task.id, kind, toMemberId: target.value, note: note.value,
    })
    panel.append(target, note, button('求助', () => ask('help')))
    if (manages) panel.append(button('转交', () => ask('transfer')), button('添加协作者', () =>
      send({ type: 'addCollaborator', taskId: task.id, memberId: target.value })))
  }

  const labels = { pending: '待处理', accepted: '已接受', declined: '已拒绝', cancelled: '已撤回' }
  for (const req of state.requests.filter(item => item.taskId === task.id)) {
    const kind = req.kind === 'help' ? '求助' : '转交'
    const row = element('p', `${name(req.fromMemberId)} → ${name(req.toMemberId)}　${kind}　${labels[req.status]}　${req.note}`)
    const decide = decision => send({ type: 'decideRequest', requestId: req.id, decision })
    if (req.status === 'pending' && req.toMemberId === actorId) {
      if (task.status !== 'done') row.append(button('接受', () => decide('accept')))
      row.append(button('拒绝', () => decide('decline')))
    }
    if (req.status === 'pending' && req.fromMemberId === actorId) row.append(button('撤回', () => decide('cancel')))
    panel.append(row)
  }
  return panel
}

export function mountWorkspace(root, store) {
  const members = store.read().members
  const actor = select(members, '演示身份')
  const taskPicker = select(store.read().tasks.map(task => ({ id: task.id, name: task.title })), '任务')
  const status = element('p', '')
  status.setAttribute('role', 'status')
  const roster = element('ul', '')
  const content = element('div', '')
  root.replaceChildren(element('label', '演示身份 ', actor), element('h2', '办公室工位'),
    roster, element('h2', '管理台'), taskPicker, status, content)

  function send(action) {
    try {
      store.dispatch(actor.value, action)
      status.textContent = ''
      render()
    } catch (error) {
      status.textContent = error.message
    }
  }

  function refreshRoster(state) {
    roster.replaceChildren(...state.members.map(member =>
      element('li', `${member.name}　${isBusy(state, member.id) ? '忙' : '闲'}`)))
  }

  function render() {
    const state = store.read()
    refreshRoster(state)
    content.replaceChildren(element('h3', '工作群'), messageThread(state, null), messageComposer(state, null, send))
    const task = state.tasks.find(item => item.id === taskPicker.value)
    if (!task) return
    const name = id => state.members.find(member => member.id === id)?.name ?? '成员'
    const timeline = element('ul', '')
    const labels = {
      help: '发起求助', transfer: '发起转交', accepted: '接受请求', declined: '拒绝请求',
      cancelled: '撤回请求', addCollaborator: '添加协作者', removeCollaborator: '移除协作者',
    }
    for (const event of state.timeline.filter(item => item.taskId === task.id)) {
      timeline.append(element('li', `${event.at}　${name(event.actorId)}　${labels[event.type]}　${name(event.memberId)}`))
    }
    content.append(element('h3', task.title), element('p', '负责人　' + name(task.assigneeId)),
      collaborationPanel(state, task, actor.value, send), element('h3', '任务讨论'),
      messageThread(state, task.id), messageComposer(state, task.id, send),
      element('h3', '协作时间线'), timeline)
  }

  actor.onchange = taskPicker.onchange = render
  render()
  // Keep unsent drafts intact while a form has focus.
  const timer = setInterval(() => {
    if (content.contains(document.activeElement)) refreshRoster(store.read())
    else render()
  }, 15000)
  return () => clearInterval(timer)
}
