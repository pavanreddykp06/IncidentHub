import { useEffect, useState } from 'react'

export function useResource(loader, key) {
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState(null)
  useEffect(() => {
    const controller = new AbortController()
    Promise.resolve().then(() => loader(controller.signal)).then((data) => {
      if (!controller.signal.aborted) setResult({ key, revision, data })
    }).catch((error) => {
      if (!controller.signal.aborted) setResult({ key, revision, error })
    })
    return () => controller.abort()
    // The key describes all inputs that affect this request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, revision])
  const current = result?.key === key && result?.revision === revision ? result : null
  return { ...current, loading: !current, reload: () => setRevision((value) => value + 1) }
}
