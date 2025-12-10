import { useState, useEffect, useRef, useCallback } from 'react'
import axios from 'axios'
import { FiRefreshCw, FiPlay, FiCopy, FiEdit2, FiBookmark, FiX, FiCheck, FiBarChart2, FiFileText, FiAlertCircle, FiLoader } from 'react-icons/fi'

const QuestionSuggestor = ({ token, onRun, onCopy, onClose, isOpen }) => {
  const [suggestions, setSuggestions] = useState(null)
  const [loading, setLoading] = useState(false)
  const [regenerating, setRegenerating] = useState(false)
  const [error, setError] = useState(null)
  const abortControllerRef = useRef(null)
  const cacheRef = useRef(null)
  const hasFetchedRef = useRef(false)

  const fetchSuggestions = useCallback(async (regenerate = false) => {
    // Abort any existing request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }

    abortControllerRef.current = new AbortController()

    // Use cache if available and not regenerating
    if (!regenerate && cacheRef.current) {
      setSuggestions(cacheRef.current)
      return
    }

    try {
      setError(null)
      if (regenerate) {
        setRegenerating(true)
      } else {
        setLoading(true)
      }

      const url = regenerate 
        ? `${import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api'}/agent/suggestions?regenerate=true`
        : `${import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api'}/agent/suggestions`

      const response = await axios.get(url, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        signal: abortControllerRef.current.signal
      })

      if (response.data) {
        // Transform the response to match expected format
        const transformedData = {
          ...response.data,
          text_queries: (response.data.text_queries || []).map((query, idx) => ({
            id: `text-${idx}`,
            query: typeof query === 'string' ? query : query.query
          })),
          graph_queries: (response.data.graph_queries || []).map((query, idx) => ({
            id: `graph-${idx}`,
            query: typeof query === 'string' ? query : query.query,
            chart_type: typeof query === 'object' ? query.chart_type : null
          }))
        }
        setSuggestions(transformedData)
        cacheRef.current = transformedData
      }
    } catch (err) {
      if (axios.isCancel(err)) {
        return
      }

      if (err.response?.status === 401) {
        setError({ type: 'unauthorized', message: 'Please login to access suggestions' })
      } else if (err.response?.status === 404 || err.response?.data?.detail?.includes('No files')) {
        setError({ type: 'empty', message: 'No files uploaded yet. Upload files to get suggestions.' })
      } else {
        setError({ 
          type: 'error', 
          message: err.response?.data?.detail || err.message || 'Failed to fetch suggestions' 
        })
      }
    } finally {
      setLoading(false)
      setRegenerating(false)
    }
  }, [token])

  useEffect(() => {
    if (!isOpen || !token) {
      // Cleanup when closed
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
      }
      return
    }

    // Only fetch if we don't have cached data
    if (!cacheRef.current) {
      fetchSuggestions()
    }

    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, token]) // fetchSuggestions is stable via useCallback

  const handleRun = (query) => {
    if (onRun) {
      onRun(query)
      onClose?.()
    }
  }

  const handleCopy = async (query) => {
    try {
      await navigator.clipboard.writeText(query)
      if (onCopy) {
        onCopy(query)
      }
    } catch (err) {
      console.error('Failed to copy:', err)
    }
  }

  if (!isOpen) return null

  return (
    <div className="absolute right-0 left-0 bottom-full z-50 mb-2">
      <div className="bg-gray-900 border border-gray-700/50 rounded-lg shadow-2xl w-full max-w-5xl mx-auto max-h-[70vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex justify-between items-center px-3 py-2 border-b border-gray-700/50 bg-gray-800/50 shrink-0">
          <div className="flex gap-2 items-center">
            <div className="px-2 py-0.5 bg-blue-500/20 text-blue-400 rounded text-xs font-medium border border-blue-500/30">
              {suggestions?.source === 'qa_bank' ? 'QA-Bank' : 'Gemini'}
            </div>
            {suggestions && (
              <div className="text-xs text-gray-400">
                {suggestions.total_verified || 0} verified • {suggestions.total_files || 0} files
              </div>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => {
                hasFetchedRef.current = false
                fetchSuggestions(true)
              }}
              disabled={regenerating || loading}
              className="px-2.5 py-1 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded text-xs font-medium transition-colors flex items-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {regenerating ? (
                <>
                  <FiLoader className="w-3 h-3 animate-spin" />
                  <span className="hidden sm:inline">Regenerating...</span>
                </>
              ) : (
                <>
                  <FiRefreshCw className="w-3 h-3" />
                  <span className="hidden sm:inline">Regenerate</span>
                </>
              )}
            </button>
            <button
              onClick={onClose}
              className="p-1 text-gray-400 rounded transition-colors hover:bg-gray-800 hover:text-gray-300"
              aria-label="Close"
            >
              <FiX className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="overflow-y-auto flex-1 p-3 space-y-3">
          {loading && !suggestions && (
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="p-2 rounded border animate-pulse bg-gray-800/40 border-gray-700/30">
                  <div className="h-3 bg-gray-700/50 rounded w-full mb-1.5"></div>
                  <div className="w-2/3 h-3 rounded bg-gray-700/50"></div>
                </div>
              ))}
            </div>
          )}

          {error && (
            <div className="flex flex-col justify-center items-center py-6 text-center">
              <div className="p-2 mb-2 rounded-full border bg-red-900/20 border-red-700/50">
                <FiAlertCircle className="w-5 h-5 text-red-400" />
              </div>
              <h3 className="mb-1 text-sm font-semibold text-gray-200">
                {error.type === 'empty' ? 'No Suggestions Available' : 'Error Loading Suggestions'}
              </h3>
              <p className="mb-2 max-w-md text-xs text-gray-400">{error.message}</p>
              {error.type !== 'empty' && (
                <button
                  onClick={() => {
                    hasFetchedRef.current = false
                    fetchSuggestions()
                  }}
                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded text-xs font-medium transition-colors"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          {suggestions && !error && (
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {/* Text Queries */}
              {suggestions.text_queries && suggestions.text_queries.length > 0 && (
                <>
                  {suggestions.text_queries.map((query) => (
                    <div
                      key={query.id || query.query}
                      className="group p-2.5 rounded-lg bg-gray-800/40 border border-gray-700/30 hover:border-blue-500/50 hover:bg-gray-800/60 transition-all cursor-pointer"
                      onClick={() => handleRun(query.query)}
                    >
                      <div className="flex gap-2 justify-between items-start">
                        <div className="flex flex-1 gap-2 items-start min-w-0">
                          <FiFileText className="w-3.5 h-3.5 text-blue-400 mt-0.5 shrink-0" />
                          <p className="flex-1 text-xs leading-snug text-gray-200 line-clamp-2">{query.query}</p>
                        </div>
                        <div className="flex gap-1 items-center opacity-0 transition-opacity group-hover:opacity-100 shrink-0">
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              handleRun(query.query)
                            }}
                            className="p-1 text-blue-400 rounded transition-colors bg-blue-600/20 hover:bg-blue-600/30 hover:text-blue-300"
                            aria-label="Run query"
                            title="Run"
                          >
                            <FiPlay className="w-3 h-3" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              handleCopy(query.query)
                            }}
                            className="p-1 text-gray-400 rounded transition-colors bg-gray-700/50 hover:bg-gray-700 hover:text-gray-300"
                            aria-label="Copy query"
                            title="Copy"
                          >
                            <FiCopy className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </>
              )}

              {/* Graph Queries */}
              {suggestions.graph_queries && suggestions.graph_queries.length > 0 && (
                <>
                  {suggestions.graph_queries.map((query) => (
                    <div
                      key={query.id || query.query}
                      className="group p-2.5 rounded-lg bg-gray-800/40 border border-gray-700/30 hover:border-purple-500/50 hover:bg-gray-800/60 transition-all cursor-pointer"
                      onClick={() => handleRun(query.query)}
                    >
                      <div className="flex gap-2 justify-between items-start">
                        <div className="flex flex-1 gap-2 items-start min-w-0">
                          <FiBarChart2 className="w-3.5 h-3.5 text-purple-400 mt-0.5 shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="mb-1 text-xs leading-snug text-gray-200 line-clamp-2">{query.query}</p>
                            {query.chart_type && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-purple-500/20 text-purple-300 rounded text-xs font-medium">
                                <FiBarChart2 className="w-2.5 h-2.5" />
                                {query.chart_type}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex gap-1 items-center opacity-0 transition-opacity group-hover:opacity-100 shrink-0">
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              handleRun(query.query)
                            }}
                            className="p-1 text-blue-400 rounded transition-colors bg-blue-600/20 hover:bg-blue-600/30 hover:text-blue-300"
                            aria-label="Run query"
                            title="Run"
                          >
                            <FiPlay className="w-3 h-3" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              handleCopy(query.query)
                            }}
                            className="p-1 text-gray-400 rounded transition-colors bg-gray-700/50 hover:bg-gray-700 hover:text-gray-300"
                            aria-label="Copy query"
                            title="Copy"
                          >
                            <FiCopy className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default QuestionSuggestor
