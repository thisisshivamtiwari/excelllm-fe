import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { FiPlay, FiRefreshCw, FiTrendingUp, FiCheckCircle, FiAlertCircle, FiLoader } from "react-icons/fi"
import ComparisonVisualizations from "@/components/ComparisonVisualizations"
import VisualizationImages from "@/components/VisualizationImages"
// Import local data files
import comparisonResults from "@/assets/visualizations/enhanced_vs_baseline_vs_groundtruth/results/three_way_comparison.json"
// Import visualization images
import categoryComparisonImg from "@/assets/visualizations/enhanced_vs_baseline_vs_groundtruth/results/visualizations/category_comparison.png"
import componentComparisonImg from "@/assets/visualizations/enhanced_vs_baseline_vs_groundtruth/results/visualizations/component_comparison.png"
import gapAnalysisImg from "@/assets/visualizations/enhanced_vs_baseline_vs_groundtruth/results/visualizations/gap_analysis.png"
import improvementDistributionImg from "@/assets/visualizations/enhanced_vs_baseline_vs_groundtruth/results/visualizations/improvement_distribution.png"
import radarChartImg from "@/assets/visualizations/enhanced_vs_baseline_vs_groundtruth/results/visualizations/radar_chart.png"
import threeWayComparisonImg from "@/assets/visualizations/enhanced_vs_baseline_vs_groundtruth/results/visualizations/three_way_comparison.png"

const ComparisonAnalysis = () => {
  const [isRunning, setIsRunning] = useState(false)
  const [status, setStatus] = useState(null)
  const [message, setMessage] = useState("")
  const [output, setOutput] = useState("")
  const [results, setResults] = useState(null)
  const [visualizationImages, setVisualizationImages] = useState([])
  const [loadingVisualizations, setLoadingVisualizations] = useState(false)

  useEffect(() => {
    loadLocalData()
  }, [])

  const loadLocalData = () => {
    // Load results from local JSON file
    try {
      console.log("Loading comparison results from local file:", comparisonResults)
      setResults(comparisonResults)
    } catch (error) {
      console.error("Error loading comparison results:", error)
      setResults(null)
    }

    // Load visualization images
    setLoadingVisualizations(true)
    try {
      const images = [
        { name: "Category Comparison", path: categoryComparisonImg },
        { name: "Component Comparison", path: componentComparisonImg },
        { name: "Gap Analysis", path: gapAnalysisImg },
        { name: "Improvement Distribution", path: improvementDistributionImg },
        { name: "Radar Chart", path: radarChartImg },
        { name: "Three Way Comparison", path: threeWayComparisonImg }
      ]
      console.log("Loaded comparison visualizations:", images)
      setVisualizationImages(images)
    } catch (error) {
      console.error("Error loading visualization images:", error)
      setVisualizationImages([])
    } finally {
      setLoadingVisualizations(false)
    }
  }

  const handleRunComparison = async () => {
    setIsRunning(true)
    setStatus(null)
    setMessage("")
    setOutput("")

    try {
      const response = await fetch(`${API_BASE_URL}/comparison/run`, {
        method: "POST",
      })

      const data = await response.json()

      if (data.status === "success") {
        setStatus("success")
        setMessage(data.message)
        setOutput(data.output || "")
        if (data.results && Object.keys(data.results).length > 0) {
          setResults(data.results)
        } else if (data.report || data.detailed_results) {
          setResults(data)
        } else {
          setResults(null)
        }
        loadLocalData() // Refresh visualizations after running
      } else {
        setStatus("error")
        setMessage(data.message || "Comparison analysis failed")
        setOutput(data.output || "")
      }
    } catch (error) {
      setStatus("error")
      setMessage(`Error: ${error.message}`)
    } finally {
      setIsRunning(false)
    }
  }

  return (
    <div className="p-4 md:p-6 lg:p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-100 mb-2 flex items-center gap-2">
            <FiTrendingUp className="h-8 w-8" />
            Comparison Analysis
          </h1>
          <p className="text-gray-400">
            Compare Enhanced Prompts vs Baseline vs Ground Truth performance
          </p>
        </div>

        {/* Run Button */}
        <div className="bg-gray-900/80 backdrop-blur-xl border border-gray-800/50 rounded-lg p-6 shadow-lg mb-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-semibold text-gray-100 mb-2">Run Comparison Analysis</h2>
              <p className="text-sm text-gray-400">
                Analyzes Enhanced Prompts, Baseline Prompts, and Ground Truth to generate comprehensive comparison
              </p>
            </div>
            <Button
              onClick={handleRunComparison}
              disabled={isRunning}
              className="shrink-0"
            >
              {isRunning ? (
                <>
                  <FiLoader className="h-4 w-4 mr-2 animate-spin" />
                  Analyzing...
                </>
              ) : (
                <>
                  <FiPlay className="h-4 w-4 mr-2" />
                  Run Comparison
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Status Message */}
        {status && (
          <div
            className={`mb-6 p-4 rounded-lg border ${
              status === "success"
                ? "bg-green-900/20 border-green-700/50 text-green-300"
                : "bg-red-900/20 border-red-700/50 text-red-300"
            }`}
          >
            <div className="flex items-start gap-2">
              {status === "success" ? (
                <FiCheckCircle className="h-5 w-5 mt-0.5 shrink-0" />
              ) : (
                <FiAlertCircle className="h-5 w-5 mt-0.5 shrink-0" />
              )}
              <div className="flex-1">
                <span className="font-medium">{message}</span>
                {status === "error" && output && (
                  <pre className="mt-2 text-xs bg-gray-950/50 p-3 rounded overflow-x-auto font-mono whitespace-pre-wrap">
                    {output}
                  </pre>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Results Display with Visualizations */}
        <div className="space-y-6">
          {results && Object.keys(results).length > 0 ? (
            <>
              <div className="bg-gray-900/80 backdrop-blur-xl border border-gray-800/50 rounded-lg p-6 shadow-lg">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-xl font-semibold text-gray-100">Comparison Results</h2>
                  <button
                    onClick={loadLocalData}
                    className="text-gray-400 hover:text-gray-100 transition-colors"
                    tabIndex={0}
                  >
                    <FiRefreshCw className="h-5 w-5" />
                  </button>
                </div>
              </div>
              <ComparisonVisualizations results={results} />
            </>
          ) : (
            <div className="bg-gray-900/80 backdrop-blur-xl border border-gray-800/50 rounded-lg p-6 shadow-lg">
              <div className="text-center py-8 text-gray-400">
                <p>No comparison results found.</p>
                <p className="text-sm mt-2">Run comparison analysis to see results here.</p>
              </div>
            </div>
          )}
          
          {/* Always show saved visualizations if they exist */}
          <VisualizationImages
            images={visualizationImages}
            title="Saved Visualizations"
            loading={loadingVisualizations}
          />
        </div>

        {/* Output Log */}
        {output && (
          <div className="bg-gray-900/80 backdrop-blur-xl border border-gray-800/50 rounded-lg p-6 shadow-lg mt-6">
            <h2 className="text-xl font-semibold text-gray-100 mb-4">Output Log</h2>
            <pre className="bg-gray-950/50 p-4 rounded-lg overflow-x-auto text-sm text-gray-300 font-mono whitespace-pre-wrap max-h-96 overflow-y-auto">
              {output}
            </pre>
          </div>
        )}
      </div>
    </div>
  )
}

export default ComparisonAnalysis

