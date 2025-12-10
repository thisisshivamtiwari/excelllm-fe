import { useState, useEffect, useRef } from "react"
import { FiSend, FiLoader, FiMessageSquare, FiCheckCircle, FiAlertCircle, FiSearch, FiShuffle, FiZap } from "react-icons/fi"
import ChartDisplay from "../components/ChartDisplay"
import QuestionSuggestor from "../components/QuestionSuggestor"
import { useAuth } from "@/contexts/AuthContext"

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api"

const AgentChat = () => {
  const { token } = useAuth()
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const [agentStatus, setAgentStatus] = useState(null)
  const [provider, setProvider] = useState("gemini") // "groq" or "gemini" - Gemini as default
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [isSearchMode, setIsSearchMode] = useState(false)
  const messagesEndRef = useRef(null)

  useEffect(() => {
    checkAgentStatus()
  }, [token, provider])

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }

  const extractChartConfig = (rawAnswer) => {
    if (!rawAnswer) {
      return { chartConfig: null, textContent: "" }
    }

    let textContent = rawAnswer
    let chartConfig = null
    let parseError = null

    const tryParse = (candidate) => {
      try {
        let parsed = candidate
        
        // If it's a string, try to parse it
        if (typeof candidate === "string") {
          parsed = JSON.parse(candidate)
          // Handle double-encoded JSON
          if (typeof parsed === "string") {
            try {
              parsed = JSON.parse(parsed)
            } catch {
              // Not double-encoded, use first parse result
            }
          }
        }
        
        if (parsed && typeof parsed === "object") {
          // Check for chart data structure
          if ((parsed.type || parsed.chart_type) && parsed.data) {
            chartConfig = parsed
            return true
          }
          // Check for success wrapper with chart data
          if (parsed.success && (parsed.chart_type || parsed.type) && parsed.data) {
            chartConfig = parsed
            return true
          }
          // Check for nested chart_config field
          if (parsed.chart_config) {
            const nestedResult = extractChartConfig(parsed.chart_config)
            if (nestedResult.chartConfig) {
              chartConfig = nestedResult.chartConfig
              return true
            }
          }
        }
      } catch (error) {
        parseError = error
      }
      return false
    }

    // If already an object
    if (typeof rawAnswer === "object") {
      if ((rawAnswer.type || rawAnswer.chart_type) && rawAnswer.data) {
        chartConfig = rawAnswer
        textContent = ""
        return { chartConfig, textContent, parseError }
      }
      if (rawAnswer.success && (rawAnswer.chart_type || rawAnswer.type) && rawAnswer.data) {
        chartConfig = rawAnswer
        textContent = ""
        return { chartConfig, textContent, parseError }
      }
      // Check for nested chart_config
      if (rawAnswer.chart_config) {
        const nestedResult = extractChartConfig(rawAnswer.chart_config)
        if (nestedResult.chartConfig) {
          return { chartConfig: nestedResult.chartConfig, textContent: nestedResult.textContent, parseError }
        }
      }
      return { chartConfig: null, textContent: JSON.stringify(rawAnswer, null, 2) }
    }

    // If it's a string, try to parse it
    if (typeof rawAnswer === "string") {
      const trimmed = rawAnswer.trim()

      // Try parsing the entire string first
      if (trimmed.startsWith("{")) {
        if (tryParse(trimmed)) {
          return { chartConfig, textContent: "", parseError: null }
        }
      }

      // Look for JSON objects in the string
      const patterns = [
        /\{"success"\s*:\s*true.*?"chart_type".*?\}/s,
        /\{"success"\s*:\s*true.*?"chart_config".*?\}/s,
        /\{"chart_type".*?\}/s,
        /\{"chart_config".*?\}/s,
        /\{"type".*?"data".*?\}/s
      ]

      for (const pattern of patterns) {
        const match = trimmed.match(pattern)
        if (match) {
          // Try to find the complete JSON by counting braces
          let braceCount = 0
          let startIdx = match.index
          let endIdx = startIdx
          
          for (let i = startIdx; i < trimmed.length; i++) {
            if (trimmed[i] === '{') braceCount++
            if (trimmed[i] === '}') braceCount--
            if (braceCount === 0 && trimmed[i] === '}') {
              endIdx = i + 1
              break
            }
          }
          
          const candidate = trimmed.substring(startIdx, endIdx)
          if (tryParse(candidate)) {
            return { chartConfig, textContent: "", parseError: null }
          }
        }
      }

      return { chartConfig: null, textContent: rawAnswer, parseError }
    }

    return { chartConfig: null, textContent: String(rawAnswer), parseError }
  }

  const checkAgentStatus = async () => {
    if (!token) {
      setAgentStatus({ available: false, message: "Please login to use agent chat" })
      return
    }
    
    try {
      const headers = {
        "Authorization": `Bearer ${token}`
      }
      
      const response = await fetch(`${API_BASE_URL}/agent/status`, { headers })
      if (response.ok) {
        const data = await response.json()
        setAgentStatus(data)
      } else if (response.status === 401) {
        setAgentStatus({ available: false, message: "Please login to use agent chat" })
      } else {
        const errorData = await response.json().catch(() => ({ detail: "Unknown error" }))
        setAgentStatus({ available: false, message: errorData.detail || "Failed to check agent status" })
      }
    } catch (error) {
      console.error("Error checking agent status:", error)
      setAgentStatus({ available: false, message: `Error: ${error.message}` })
    }
  }

  const handleSend = async (e, questionText = null, options = {}) => {
    const { isFallback = false, fallbackDepth = 0, providerOverride = null } = options
    if (e) e.preventDefault()

    const activeProvider = providerOverride || provider
    const messageText = questionText || input.trim()
    if (!messageText || (loading && !isFallback)) return

    if (!isFallback) {
      const userMessage = {
        role: "user",
        content: messageText,
        timestamp: new Date().toISOString(),
        provider: activeProvider
      }

      setMessages((prev) => [...prev, userMessage])
      setInput("")
      setLoading(true)
    }

    if (!token) {
      const errorMessage = {
        role: "assistant",
        content: "Please login to use agent chat",
        success: false,
        provider: activeProvider,
        timestamp: new Date().toISOString()
      }
      setMessages((prev) => [...prev, errorMessage])
      setLoading(false)
      return
    }

    try {
      const headers = {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      }
      
      const response = await fetch(`${API_BASE_URL}/agent/query`, {
        method: "POST",
        headers,
        body: JSON.stringify({ 
          question: messageText,
          provider: activeProvider
        })
      })

      if (!response.ok) {
        if (response.status === 401) {
          throw new Error("Please login to use agent chat")
        }
        const errorData = await response.json().catch(() => ({ detail: "Unknown error" }))
        throw new Error(errorData.detail || "Failed to process query")
      }

      const data = await response.json()
      
      console.log("📥 API Response:", data)
      
      // Check if request failed
      if (!data.success) {
        const errorMessage = {
          role: "assistant",
          content: data.answer_short || data.error || "Query failed",
          success: false,
          provider: activeProvider,
          timestamp: new Date().toISOString()
        }
        setMessages((prev) => [...prev, errorMessage])
        return
      }
      
      // Check for chart_config at top level first
      let chartConfig = null
      let textContent = ""
      let parseError = null
      
      if (data.chart_config) {
        console.log("🔍 Found chart_config at top level")
        // Chart config is directly available
        const result = extractChartConfig(data.chart_config)
        chartConfig = result.chartConfig
        textContent = result.textContent
        parseError = result.parseError
        if (chartConfig) {
          console.log("✅ Extracted chart config from top level")
        }
      }
      
      // If no chart config found, check answer fields for embedded chart
      if (!chartConfig) {
        // Try answer_short first (might contain chart config as JSON string)
        if (data.answer_short) {
          console.log("🔍 Checking answer_short for chart config")
          const result = extractChartConfig(data.answer_short)
          if (result.chartConfig) {
            chartConfig = result.chartConfig
            textContent = result.textContent
            parseError = result.parseError
            console.log("✅ Extracted chart config from answer_short")
          }
        }
        
        // Try answer_detailed if answer_short didn't have chart
        if (!chartConfig && data.answer_detailed) {
          console.log("🔍 Checking answer_detailed for chart config")
          const result = extractChartConfig(data.answer_detailed)
          if (result.chartConfig) {
            chartConfig = result.chartConfig
            textContent = result.textContent
            parseError = result.parseError
            console.log("✅ Extracted chart config from answer_detailed")
          }
        }
      }
      
      // Extract text content from answer fields
      // Priority: answer_short > answer_detailed > error
      // If chart is present, suppress redundant descriptive text
      if (!textContent || textContent.trim() === "") {
        if (data.answer_short && typeof data.answer_short === 'string' && data.answer_short.trim() !== "") {
          // Try to parse if it's JSON, otherwise use as-is
          try {
            const parsed = JSON.parse(data.answer_short)
            // If it's an object, check if it has text property or is a chart config
            if (typeof parsed === 'object' && parsed.text) {
              textContent = parsed.text
            } else if (typeof parsed === 'string') {
              textContent = parsed
            } else {
              // It's an object but not a chart config we recognized, skip it
              textContent = ""
            }
          } catch {
            // Not JSON, use as plain text
            textContent = data.answer_short
          }
        } else if (data.answer_detailed && typeof data.answer_detailed === 'string' && data.answer_detailed.trim() !== "") {
          try {
            const parsed = JSON.parse(data.answer_detailed)
            if (typeof parsed === 'object' && parsed.text) {
              textContent = parsed.text
            } else if (typeof parsed === 'string') {
              textContent = parsed
            } else {
              textContent = ""
            }
          } catch {
            textContent = data.answer_detailed
          }
        } else if (data.error && typeof data.error === 'string' && data.error.trim() !== "") {
          textContent = data.error
        }
      }
      
      // If chart is present, check if text content is just a redundant description
      if (chartConfig && textContent && textContent.trim() !== "") {
        const textLower = textContent.toLowerCase()
        // Patterns that indicate the text is just describing the chart
        const redundantPatterns = [
          /is displayed below as a (bar|line|pie|scatter|chart)/i,
          /is displayed (below|above) (as|in) a/i,
          /chart (below|above|is shown)/i,
          /(bar|line|pie|scatter) chart (below|above|is shown)/i,
          /displayed (below|above)/i,
          /shown (below|above)/i
        ]
        
        const isRedundant = redundantPatterns.some(pattern => pattern.test(textContent))
        
        // Also check if text is very short and just describes what the chart shows
        if (isRedundant || (textContent.length < 100 && textLower.includes('chart'))) {
          // Suppress redundant text when chart is present
          textContent = ""
        }
      }
      
      // If we still don't have text content and no chart, show a default message
      if (!textContent && !chartConfig) {
        textContent = data.answer_short || data.answer_detailed || "No response received"
      }
      
      console.log("📊 Final result:", { 
        hasChart: !!chartConfig, 
        hasText: !!textContent && textContent.trim() !== "",
        textContent: textContent.substring(0, 100),
        success: data.success
      })

      const assistantMessage = {
        role: "assistant",
        content: textContent,
        chartConfig: chartConfig,
        success: data.success,
        intermediateSteps: data.intermediate_steps || [],
        provider: data.provider || activeProvider,
        modelName: data.model_name,
        timestamp: new Date().toISOString()
      }

      setMessages((prev) => [...prev, assistantMessage])

      const jsonErrorMessage = parseError?.message || ""
      const answerText = data.answer_short || data.answer_detailed || ""
      const looksLikeTruncation = jsonErrorMessage.includes("Unexpected end") || jsonErrorMessage.includes("Unterminated") || (typeof answerText === "string" && answerText.length > 3500)

      if (!chartConfig && looksLikeTruncation && fallbackDepth < 1) {
        const fallbackQuestion = `${messageText} (limit to the last 60 days)`
        const fallbackNotice = {
          role: "assistant",
          content: "The chart data was too large to render. Fetching a focused view for the last 60 days...",
          success: false,
          provider: activeProvider,
          timestamp: new Date().toISOString()
        }

        setMessages((prev) => [...prev, fallbackNotice])

        await handleSend(null, fallbackQuestion, {
          isFallback: true,
          fallbackDepth: fallbackDepth + 1,
          providerOverride: activeProvider
        })
      }
    } catch (error) {
      const errorMessage = {
        role: "assistant",
        content: `Error: ${error.message}`,
        success: false,
        provider: activeProvider,
        timestamp: new Date().toISOString()
      }
      setMessages((prev) => [...prev, errorMessage])
    } finally {
      if (!isFallback) {
        setLoading(false)
      }
    }
  }

  const isAgentAvailable = agentStatus?.providers?.[provider]?.available ?? false
  const agentModelName = agentStatus?.providers?.[provider]?.model_name

  return (
    <div className="flex relative flex-col h-full text-gray-100 bg-gray-950">
      {/* Provider Toggle and Status - Top Right */}
      <div className="flex absolute top-4 right-4 z-10 flex-col gap-2 items-end">
        {/* Agent Status Indicator */}
        {agentStatus && (
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium backdrop-blur-md border shadow-md ${
            isAgentAvailable
              ? "bg-green-900/30 border-green-700/50 text-green-300"
              : "bg-red-900/30 border-red-700/50 text-red-300"
          }`}>
            {isAgentAvailable ? (
              <>
                <FiCheckCircle className="w-3 h-3" />
                <span>Agent Ready</span>
              </>
            ) : (
              <>
                <FiAlertCircle className="w-3 h-3" />
                <span>Agent Unavailable</span>
              </>
            )}
            {agentModelName && (
              <span className="ml-1 text-gray-400">• {agentModelName}</span>
            )}
          </div>
        )}
          
          {/* Provider Toggle */}
        <div className="flex gap-1 p-1 rounded-full border shadow-lg backdrop-blur-md bg-gray-800/80 border-gray-700/50">
              <button
                onClick={() => setProvider("groq")}
            className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                  provider === "groq"
                ? "bg-blue-600 text-white shadow-md"
                : "text-gray-400 hover:text-white hover:bg-gray-700/50"
                }`}
                disabled={loading}
            aria-label="Switch to Groq"
              >
            🤖 Groq
              </button>
              <button
                onClick={() => setProvider("gemini")}
            className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                  provider === "gemini"
                ? "bg-purple-600 text-white shadow-md"
                : "text-gray-400 hover:text-white hover:bg-gray-700/50"
                }`}
                disabled={loading}
            aria-label="Switch to Gemini"
              >
            ✨ Gemini
              </button>
            </div>
          </div>
          
      {/* Messages Area - Scrollable */}
      <div className="overflow-y-auto flex-1 px-4 py-6 pb-24">
        <div className="mx-auto max-w-5xl">
            {messages.length === 0 ? (
            <div className="flex flex-col justify-center items-center h-full min-h-[60vh] text-gray-500">
              <div className="relative mb-6">
                <div className="absolute inset-0 bg-gradient-to-r rounded-full blur-3xl from-blue-500/20 to-purple-500/20"></div>
                <FiMessageSquare className="relative w-20 h-20 opacity-50" />
              </div>
              <p className="mb-2 text-xl font-medium text-gray-400">Start a conversation</p>
              <p className="max-w-md text-sm text-center text-gray-500">
                  Ask questions about your data, request calculations, analyze trends, or compare entities.
                </p>
              </div>
            ) : (
            <div className="space-y-6">
                {messages.map((message, idx) => (
                  <div
                    key={`${message.timestamp}-${idx}`}
                    className={`flex gap-3 ${
                      message.role === "user" ? "justify-end" : "justify-start"
                    } animate-fade-in`}
                  >
                    <div
                      className={`${
                        message.chartConfig ? "max-w-[90%]" : "max-w-[75%]"
                      } rounded-xl px-4 py-3 backdrop-blur-xl border ${
                        message.role === "user"
                          ? "bg-blue-500/20 text-white border-blue-400/30 shadow-lg shadow-blue-500/10"
                          : message.success === false
                          ? "bg-red-900/20 border-red-700/30 backdrop-blur-xl"
                          : "bg-gray-800/30 border-gray-700/40 backdrop-blur-xl shadow-lg"
                      }`}
                    >
                      <div className="flex gap-2 items-start">
                        <div className="flex-1">
                          {message.content && message.content.trim() !== "" && (
                            <p className="mb-2 text-sm leading-relaxed text-white whitespace-pre-wrap">{message.content}</p>
                          )}
                          
                        {/* Chart Display */}
                          {message.chartConfig && (
                            <div className="space-y-3">
                              <ChartDisplay chartConfig={message.chartConfig} />
                            </div>
                          )}
                        
                        {/* Show message if no chart and no content */}
                        {!message.chartConfig && (!message.content || message.content.trim() === "") && (
                          <p className="italic text-gray-400">No response received</p>
                          )}
                          
                          {/* Provider Badge */}
                          {message.provider && (
                            <div className="flex gap-2 items-center mt-2">
                              <span className={`text-xs px-2 py-1 rounded-lg font-medium backdrop-blur-sm border ${
                                message.provider === "groq" 
                                  ? "bg-blue-500/20 text-blue-300 border-blue-500/30" 
                                  : "bg-purple-500/20 text-purple-300 border-purple-500/30"
                              }`}>
                                {message.provider === "groq" ? "🤖 Groq" : "✨ Gemini"}
                                {message.modelName && ` • ${message.modelName}`}
                              </span>
                            </div>
                          )}
                          
                          {/* Intermediate Steps */}
                          {message.intermediateSteps && message.intermediateSteps.length > 0 && (
                            <details className="pt-2 mt-2 border-t border-gray-700/30">
                              <summary className="mb-1.5 text-xs text-gray-400 cursor-pointer hover:text-gray-300">
                                🔍 View reasoning steps ({message.intermediateSteps.length})
                              </summary>
                              <div className="mt-1.5 space-y-1">
                                {message.intermediateSteps.map((step, stepIdx) => (
                                  <div key={stepIdx} className="pl-2.5 text-xs text-gray-500 border-l-2 border-gray-700/50">
                                    <span className="text-gray-400">Step {stepIdx + 1}:</span> {step.action || "N/A"}: {step.action_input || "N/A"}
                                  </div>
                                ))}
                              </div>
                            </details>
                          )}
                        </div>
                      </div>
                      <p className="flex gap-1.5 items-center mt-2 text-xs text-gray-400">
                        <span className="w-1 h-1 rounded-full bg-gray-500"></span>
                        {new Date(message.timestamp).toLocaleTimeString()}
                      </p>
                    </div>
                  </div>
                ))}
                {loading && (
                  <div className="flex gap-4 justify-start">
                    <div className="p-4 rounded-xl border backdrop-blur-xl bg-gray-800/30 border-gray-700/40 shadow-lg">
                      <div className="flex gap-2 items-center">
                        <FiLoader className="text-blue-400 animate-spin" />
                        <span className="text-gray-300">Thinking...</span>
                      </div>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
            </div>
            )}
        </div>
          </div>

      {/* Fixed Input Area - Bottom - Glassmorphism Card */}
      <div className="flex absolute right-0 bottom-0 left-0 justify-center px-4 pb-6">
        <div className="relative w-full max-w-5xl">
          {/* Question Suggestions Dropdown */}
          {showSuggestions && token && (
            <QuestionSuggestor
              token={token}
              isOpen={showSuggestions}
              onRun={(query) => {
                setInput(query)
                handleSend(null, query)
                setShowSuggestions(false)
              }}
              onCopy={(query) => {
                console.log('Copied:', query)
              }}
              onEditSave={(id, value, type) => {
                console.log('Saved edit:', { id, value, type })
              }}
              onClose={() => setShowSuggestions(false)}
            />
          )}
          
          <div className="p-4 rounded-lg border shadow-2xl backdrop-blur-xl bg-gray-900/40 border-gray-700/30">
            {/* Input Row */}
            <form onSubmit={handleSend} className="flex gap-2 items-center">
              {/* Left Icons */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsSearchMode(!isSearchMode)}
                  className={`p-2 rounded-lg transition-colors ${
                    isSearchMode
                      ? 'text-teal-400 border border-teal-500/50 bg-teal-500/10 hover:bg-teal-500/20'
                      : 'text-gray-400 hover:text-gray-300 hover:bg-gray-800/50'
                  }`}
                  aria-label="Search"
                >
                  <FiSearch className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const exampleQueries = [
                      "What is the total production quantity?",
                      "Show me daily production trend as a line chart",
                      "Which product has the most defects?",
                      "Compare production efficiency across different lines"
                    ]
                    const randomQuery = exampleQueries[Math.floor(Math.random() * exampleQueries.length)]
                    setInput(randomQuery)
                  }}
                  className="p-2 text-gray-400 rounded-lg transition-colors hover:text-gray-300 hover:bg-gray-800/50"
                  aria-label="Shuffle"
                >
                  <FiShuffle className="w-4 h-4" />
                </button>
                <div className="mx-1 w-px h-6 bg-gray-700/50"></div>
                <button
                  type="button"
                  onClick={() => setShowSuggestions(true)}
                  className="p-2 text-gray-400 rounded-lg transition-colors hover:text-gray-300 hover:bg-gray-800/50"
                  aria-label="Suggestions"
                >
                  <FiZap className="w-4 h-4" />
                </button>
              </div>

              {/* Input Field */}
              <div className="relative flex-1">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask anything"
                className="px-4 py-3 w-full placeholder-gray-500 text-white bg-transparent border-0 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={loading || !agentStatus?.providers?.[provider]?.available}
                aria-label="Message input"
              />
              </div>

              {/* Send Button */}
              <button
                type="submit"
                disabled={loading || !input.trim() || !agentStatus?.providers?.[provider]?.available}
                className="p-2 text-gray-300 rounded-lg transition-all bg-gray-800/60 hover:text-white hover:bg-gray-800/80 disabled:opacity-50 disabled:cursor-not-allowed active:scale-95"
                aria-label="Send message"
              >
                {loading ? (
                  <FiLoader className="w-4 h-4 animate-spin" />
                ) : (
                  <FiSend className="w-4 h-4" />
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}

export default AgentChat

