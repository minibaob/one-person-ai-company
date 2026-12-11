/**
 * @typedef {{id: string, name: string, role: '老板'|'大主管'|'组长'|'员工'}} Member
 * @typedef {{id: string, title: string, assigneeId: string, status: 'active'|'paused'|'done'}} Task
 * @typedef {{taskId: string, memberId: string, role: 'collaborator'|'helper'}} Collaborator
 * @typedef {{id: string, taskId: string|null, authorId: string, mentionIds: string[], body: string, at: string}} Message
 * @typedef {{id: string, taskId: string, kind: 'help'|'transfer', fromMemberId: string,
 *   toMemberId: string, assigneeId: string, note: string, status: string}} Request
 * @typedef {{id: string, taskId: string, actorId: string, memberId: string,
 *   type: string, at: string, requestId?: string}} Event
 * @typedef {{members: Member[], tasks: Task[], collaborators: Collaborator[],
 *   messages: Message[], requests: Request[], timeline: Event[]}} State
 */

/** @returns {State} */
export function createState(members, tasks) {
  return structuredClone({ members, tasks, collaborators: [], messages: [], requests: [], timeline: [] })
}

export function isBusy(state, memberId) {
  return state.tasks.some(task => task.status === 'active' && (
    task.assigneeId === memberId || state.collaborators.some(link =>
      link.taskId === task.id && link.memberId === memberId)
  ))
}
