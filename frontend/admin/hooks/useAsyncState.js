export function createAsyncState(initialData = null) {
  let state = { status: "idle", data: initialData, error: null };
  return {
    getState: () => state,
    setLoading: () => { state = { ...state, status: "loading", error: null }; },
    setReady: (data) => { state = { status: "ready", data, error: null }; },
    setError: (error) => { state = { ...state, status: "error", error }; }
  };
}
