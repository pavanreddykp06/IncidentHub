import { useEffect, useId, useRef } from 'react'

export function ConfirmDialog({ title, message, confirmLabel = 'Confirm', onConfirm, onClose }) {
  const dialog = useRef(null)
  const titleId = useId()
  const messageId = useId()
  useEffect(() => {
    const element = dialog.current
    element.showModal()
    return () => { if (element.open) element.close() }
  }, [])

  function close(callback) {
    dialog.current.close()
    callback()
  }

  return <dialog className="panel confirm-dialog" ref={dialog} aria-labelledby={titleId} aria-describedby={messageId}
    onCancel={(event) => { event.preventDefault(); close(onClose) }}>
    <div className="stack">
      <h2 id={titleId}>{title}</h2>
      <p id={messageId}>{message}</p>
      <div className="actions"><button className="button secondary" autoFocus onClick={() => close(onClose)}>Cancel</button>
        <button className="button" onClick={() => close(onConfirm)}>{confirmLabel}</button></div>
    </div>
  </dialog>
}
