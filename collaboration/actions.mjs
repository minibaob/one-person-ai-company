// A local adapter. Bind actorId from the authenticated session in a server adapter.
export function createStore(initialState) {
  let state = structuredClone(initialState)

  function dispatch(actorId, action) {
    const draft = structuredClone(state)
    const member = id => {
      const result = draft.members.find(item => item.id === id)
      if (!result) throw new Error('成员不存在')
      return result
    }
    const taskById = id => {
      const task = draft.tasks.find(item => item.id === id)
      if (!task) throw new Error('任务不存在')
      return task
    }
    const actor = member(actorId)
    const at = new Date().toISOString()
    const id = () => globalThis.crypto.randomUUID()
    const log = (taskId, memberId, type, requestId) => {
      draft.timeline.push({ id: id(), taskId, actorId, memberId, type, at, requestId })
    }
    const related = (task, memberId) => draft.collaborators.some(link =>
      link.taskId === task.id && link.memberId === memberId)
    const manages = task => actor.role === '大主管' || task.assigneeId === actorId
    const requireOpen = task => {
      if (task.status === 'done') throw new Error('任务已完成')
    }
    const text = (value, max) => {
      if (typeof value !== 'string' || !value.trim() || value.trim().length > max) {
        throw new Error(`请输入 1 至 ${max} 字符`)
      }
      return value.trim()
    }

    switch (action.type) {
      case 'postMessage': {
        const taskId = action.taskId ?? null
        if (taskId !== null) taskById(taskId)
        const mentionIds = [...new Set(action.mentionIds ?? [])]
        mentionIds.forEach(member)
        draft.messages.push({
          id: id(), taskId, authorId: actorId, mentionIds, body: text(action.body, 2000), at,
        })
        break
      }
      case 'addCollaborator':
      case 'removeCollaborator': {
        const task = taskById(action.taskId)
        const target = member(action.memberId)
        requireOpen(task)
        if (!manages(task)) throw new Error('只有负责人或大主管可管理协作者')
        const exists = related(task, target.id)
        if (action.type === 'addCollaborator') {
          if (target.role === '老板' || target.id === task.assigneeId) throw new Error('请选择其他员工')
          if (exists) break
          draft.collaborators.push({ taskId: task.id, memberId: target.id, role: 'collaborator' })
        } else {
          if (!exists) break
          draft.collaborators = draft.collaborators.filter(link =>
            link.taskId !== task.id || link.memberId !== target.id)
        }
        log(task.id, target.id, action.type)
        break
      }
      case 'requestCollaboration': {
        const task = taskById(action.taskId)
        const target = member(action.toMemberId)
        const { kind } = action
        requireOpen(task)
        if (kind !== 'help' && kind !== 'transfer') throw new Error('请求类型无效')
        if (!manages(task) && !(kind === 'help' && related(task, actorId))) {
          throw new Error('当前成员不能发起这类请求')
        }
        if (target.role === '老板' || target.id === actorId || target.id === task.assigneeId ||
            (kind === 'help' && related(task, target.id))) throw new Error('请选择可接收请求的员工')
        if (draft.requests.some(req => req.taskId === task.id && req.kind === kind &&
            req.status === 'pending' && (kind === 'transfer' ||
              (req.fromMemberId === actorId && req.toMemberId === target.id)))) {
          throw new Error('已有待处理请求')
        }
        const request = {
          id: id(), taskId: task.id, kind, fromMemberId: actorId, toMemberId: target.id,
          assigneeId: task.assigneeId, note: text(action.note, 500), status: 'pending',
        }
        draft.requests.push(request)
        log(task.id, target.id, kind, request.id)
        break
      }
      case 'decideRequest': {
        const req = draft.requests.find(item => item.id === action.requestId)
        if (!req || req.status !== 'pending') throw new Error('请求已处理或不存在')
        const { decision } = action
        if (!['accept', 'decline', 'cancel'].includes(decision)) throw new Error('决定无效')
        const allowedActor = decision === 'cancel' ? req.fromMemberId : req.toMemberId
        if (actorId !== allowedActor) throw new Error('无权处理此请求')
        const task = taskById(req.taskId)
        if (decision === 'accept') {
          requireOpen(task)
          if (req.kind === 'transfer') {
            if (task.assigneeId !== req.assigneeId) throw new Error('负责人已变更，请重新发起')
            task.assigneeId = req.toMemberId
            draft.collaborators = draft.collaborators.filter(link =>
              link.taskId !== task.id || link.memberId !== req.toMemberId)
          } else if (task.assigneeId !== req.toMemberId && !related(task, req.toMemberId)) {
            draft.collaborators.push({ taskId: task.id, memberId: req.toMemberId, role: 'helper' })
          }
        }
        req.status = { accept: 'accepted', decline: 'declined', cancel: 'cancelled' }[decision]
        log(task.id, decision === 'cancel' ? req.toMemberId : req.fromMemberId, req.status, req.id)
        break
      }
      default:
        throw new Error('动作无效')
    }

    state = draft
    return read()
  }

  function read() {
    return structuredClone(state)
  }

  return { read, dispatch }
}
