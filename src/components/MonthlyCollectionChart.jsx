import { useState, useMemo, useRef, useEffect, useCallback } from 'react'
import {
  ComposedChart,
  AreaChart,
  Bar,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  ReferenceLine
} from 'recharts'
import {
  ChevronLeft,
  ChevronRight,
  BarChart3,
  Activity,
  TrendingUp,
  TrendingDown,
  Award,
  Sparkles
} from 'lucide-react'

function formatCurrency(amount) {
  return '₹' + Number(amount || 0).toLocaleString('en-IN')
}

function formatAxisTick(v) {
  if (!v || v === 0) return '₹0'
  if (v >= 100000) {
    const lakhs = v / 100000
    return `₹${Number.isInteger(lakhs) ? lakhs : lakhs.toFixed(1)}L`
  }
  if (v >= 1000) {
    const k = v / 1000
    return `₹${Number.isInteger(k) ? k : k.toFixed(1)}k`
  }
  return `₹${v}`
}

function computeNiceAxis(maxValue) {
  const rawMax = Math.max(maxValue || 0, 1000)
  const roughStep = rawMax / 4
  const magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)))
  const residual = roughStep / magnitude
  let niceFraction = 1
  if (residual > 5) niceFraction = 10
  else if (residual > 2.5) niceFraction = 5
  else if (residual > 2) niceFraction = 2.5
  else if (residual > 1) niceFraction = 2
  const step = niceFraction * magnitude
  return {
    yMax: step * 4,
    yTicks: [0, step, step * 2, step * 3, step * 4]
  }
}

function RichChartTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null
  const item = payload[0]?.payload
  if (!item) return null

  return (
    <div className="bg-white/95 dark:bg-gray-900/95 backdrop-blur-md rounded-xl shadow-xl border border-gray-200/80 dark:border-gray-700/80 p-3.5 min-w-[195px]">
      <div className="flex items-center justify-between gap-3 mb-2 pb-1.5 border-b border-gray-100 dark:border-gray-800">
        <span className="text-xs font-semibold text-gray-900 dark:text-gray-100">{item.name}</span>
        {item.momChange !== null && (
          <span
            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-semibold ${
              item.momChange >= 0
                ? 'bg-emerald-50 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400'
                : 'bg-amber-50 dark:bg-amber-900/40 text-amber-700 dark:text-amber-400'
            }`}
          >
            {item.momChange >= 0 ? '↑' : '↓'} {Math.abs(item.momChange)}%
          </span>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="flex items-center gap-1.5 text-gray-500 dark:text-gray-400">
            <span className="w-2 h-2 rounded-full bg-blue-500" />
            Collected
          </span>
          <span className="font-bold text-gray-900 dark:text-white">{formatCurrency(item.collected)}</span>
        </div>

        <div className="flex items-center justify-between text-xs">
          <span className="flex items-center gap-1.5 text-gray-500 dark:text-gray-400">
            <span className="w-2 h-2 rounded-full bg-indigo-300 dark:bg-indigo-700" />
            Target
          </span>
          <span className="font-medium text-gray-600 dark:text-gray-300">{formatCurrency(item.expected)}</span>
        </div>

        {item.expected > 0 && (
          <div className="pt-1">
            <div className="flex items-center justify-between text-[10px] text-gray-400 mb-1">
              <span>{item.count} student{item.count !== 1 ? 's' : ''} paid</span>
              <span className="font-semibold text-blue-600 dark:text-blue-400">{item.collectionRate}%</span>
            </div>
            <div className="w-full h-1.5 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-500 transition-all"
                style={{ width: `${Math.min(100, item.collectionRate)}%` }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export function MonthlyCollectionChart({
  monthlyData = [],
  selectedMonth,
  selectedYear,
  onSelectMonth
}) {
  const [chartType, setChartType] = useState('bars') // 'bars' | 'area'
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)
  const scrollRef = useRef(null)
  const dragStateRef = useRef({ isDown: false, startX: 0, scrollLeft: 0, moved: false })

  const { yMax, yTicks, avgCollected, peakMonth, selectedEntry } = useMemo(() => {
    const maxDataVal = monthlyData.reduce(
      (max, d) => Math.max(max, d.collected || 0, d.expected || 0),
      0
    )
    const { yMax: computedMax, yTicks: computedTicks } = computeNiceAxis(maxDataVal)

    const activeMonths = monthlyData.filter(d => d.collected > 0)
    const avg = activeMonths.length > 0
      ? Math.round(activeMonths.reduce((s, d) => s + d.collected, 0) / activeMonths.length)
      : 0

    let peak = null
    monthlyData.forEach(d => {
      if (d.collected > 0 && (!peak || d.collected > peak.collected)) {
        peak = d
      }
    })

    const current = monthlyData.find(d => d.month === selectedMonth && d.year === selectedYear) || null

    return {
      yMax: computedMax,
      yTicks: computedTicks,
      avgCollected: avg,
      peakMonth: peak,
      selectedEntry: current
    }
  }, [monthlyData, selectedMonth, selectedYear])

  const updateScrollIndicators = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    setCanScrollLeft(el.scrollLeft > 4)
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
  }, [])

  // Smoothly scroll so the selected month is comfortably visible in the 6-month viewport
  useEffect(() => {
    const el = scrollRef.current
    if (!el || monthlyData.length === 0) return

    const selectedIdx = monthlyData.findIndex(
      d => d.month === selectedMonth && d.year === selectedYear
    )
    if (selectedIdx === -1) {
      el.scrollLeft = el.scrollWidth
      updateScrollIndicators()
      return
    }

    const slotWidth = el.scrollWidth / monthlyData.length
    // Position selected month near right-center of the 6-month visible window
    const targetLeft = Math.max(
      0,
      (selectedIdx + 1) * slotWidth - el.clientWidth + slotWidth * 0.5
    )

    el.scrollTo({ left: targetLeft, behavior: 'smooth' })
    const timer = setTimeout(updateScrollIndicators, 320)
    return () => clearTimeout(timer)
  }, [monthlyData, selectedMonth, selectedYear, updateScrollIndicators])

  useEffect(() => {
    updateScrollIndicators()
    window.addEventListener('resize', updateScrollIndicators)
    return () => window.removeEventListener('resize', updateScrollIndicators)
  }, [updateScrollIndicators, monthlyData.length])

  const scrollByMonths = (direction) => {
    const el = scrollRef.current
    if (!el) return
    const step = Math.max(220, el.clientWidth * 0.55)
    el.scrollBy({ left: direction * step, behavior: 'smooth' })
  }

  // Click-and-drag horizontal panning for desktop mouse users
  const handleMouseDown = (e) => {
    const el = scrollRef.current
    if (!el) return
    dragStateRef.current = {
      isDown: true,
      startX: e.pageX - el.offsetLeft,
      scrollLeft: el.scrollLeft,
      moved: false
    }
  }

  const handleMouseMove = (e) => {
    if (!dragStateRef.current.isDown) return
    const el = scrollRef.current
    if (!el) return
    const x = e.pageX - el.offsetLeft
    const walk = x - dragStateRef.current.startX
    if (Math.abs(walk) > 5) {
      dragStateRef.current.moved = true
      el.scrollLeft = dragStateRef.current.scrollLeft - walk
    }
  }

  const handleMouseUpOrLeave = () => {
    dragStateRef.current.isDown = false
  }

  const handlePointSelect = (entry) => {
    if (dragStateRef.current.moved) return
    const item = entry?.month ? entry : entry?.payload
    if (item?.month && item?.year && onSelectMonth) {
      onSelectMonth(item.month, item.year)
    }
  }

  const renderCustomXTick = ({ x, y, payload }) => {
    const item = monthlyData[payload.index]
    if (!item) return null
    const isSelected = item.month === selectedMonth && item.year === selectedYear

    return (
      <g
        transform={`translate(${x},${y})`}
        onClick={() => !dragStateRef.current.moved && onSelectMonth?.(item.month, item.year)}
        className="cursor-pointer"
      >
        {isSelected && (
          <rect
            x={-28}
            y={4}
            width={56}
            height={22}
            rx={11}
            className="fill-blue-600 dark:fill-blue-500"
          />
        )}
        <text
          x={0}
          y={19}
          textAnchor="middle"
          className={`text-[11px] select-none transition-colors ${
            isSelected
              ? 'fill-white font-semibold'
              : 'fill-gray-500 dark:fill-gray-400 font-medium hover:fill-gray-800 dark:hover:fill-gray-200'
          }`}
        >
          {item.shortName}
        </text>
      </g>
    )
  }

  // Size inner canvas so ~6 months fit cleanly in viewport, scrolling smoothly for more months
  const visibleWindowMonths = 6
  const canvasWidthPercent = Math.max(100, (monthlyData.length / visibleWindowMonths) * 100)
  const canvasMinWidthPx = Math.max(420, monthlyData.length * 88)
  const CHART_HEIGHT = 285
  const CHART_MARGIN = { top: 20, right: 18, left: 14, bottom: 8 }
  const X_AXIS_HEIGHT = 34

  return (
    <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700/80 p-5 shadow-sm flex flex-col justify-between">
      {/* Top Header & Controls */}
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                Monthly Collection Trend
              </h3>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300">
                <Sparkles size={10} />
                {monthlyData.length} Months
              </span>
            </div>
            <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">
              Swipe or scroll horizontally · Click any month to inspect
            </p>
          </div>

          <div className="flex items-center gap-2">
            {/* Chart Mode Toggle */}
            <div className="inline-flex items-center p-0.5 rounded-lg bg-gray-100 dark:bg-gray-900 border border-gray-200/60 dark:border-gray-700">
              <button
                type="button"
                onClick={() => setChartType('bars')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer ${
                  chartType === 'bars'
                    ? 'bg-white dark:bg-gray-800 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                }`}
                title="Capsule Bar & Trend View"
              >
                <BarChart3 size={13} />
                <span>Bars</span>
              </button>
              <button
                type="button"
                onClick={() => setChartType('area')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer ${
                  chartType === 'area'
                    ? 'bg-white dark:bg-gray-800 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                }`}
                title="Smooth Area Wave View"
              >
                <Activity size={13} />
                <span>Wave</span>
              </button>
            </div>

            {/* Horizontal Scroll Buttons */}
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => scrollByMonths(-1)}
                disabled={!canScrollLeft}
                className="p-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Scroll to earlier months"
              >
                <ChevronLeft size={15} />
              </button>
              <button
                type="button"
                onClick={() => scrollByMonths(1)}
                disabled={!canScrollRight}
                className="p-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Scroll to newer months"
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        </div>

        {/* Stylish Mini Insight Pills */}
        <div className="grid grid-cols-3 gap-2.5 mb-4">
          <div className="px-3 py-2 rounded-xl bg-gray-50/90 dark:bg-gray-900/60 border border-gray-100 dark:border-gray-700/60">
            <p className="text-[10px] font-medium uppercase tracking-wider text-gray-400 dark:text-gray-500">
              Monthly Avg
            </p>
            <p className="text-sm font-bold text-gray-900 dark:text-gray-100 mt-0.5">
              {formatCurrency(avgCollected)}
            </p>
          </div>

          <button
            type="button"
            onClick={() => peakMonth && onSelectMonth?.(peakMonth.month, peakMonth.year)}
            className="text-left px-3 py-2 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-100/80 dark:border-indigo-800/40 hover:bg-indigo-50 dark:hover:bg-indigo-900/40 transition-colors cursor-pointer"
            title={peakMonth ? `Jump to ${peakMonth.name}` : undefined}
          >
            <p className="text-[10px] font-medium uppercase tracking-wider text-indigo-500 dark:text-indigo-400 flex items-center gap-1">
              <Award size={11} />
              Peak ({peakMonth ? peakMonth.shortName : '—'})
            </p>
            <p className="text-sm font-bold text-indigo-700 dark:text-indigo-300 mt-0.5">
              {peakMonth ? formatCurrency(peakMonth.collected) : '₹0'}
            </p>
          </button>

          <div className="px-3 py-2 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-100/80 dark:border-emerald-800/40">
            <p className="text-[10px] font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
              {selectedEntry?.momChange !== null && selectedEntry?.momChange < 0 ? (
                <TrendingDown size={11} />
              ) : (
                <TrendingUp size={11} />
              )}
              {selectedEntry ? selectedEntry.shortName : 'Selected'}
            </p>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <p className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
                {selectedEntry ? `${selectedEntry.collectionRate}%` : '0%'}
              </p>
              {selectedEntry?.momChange !== null && selectedEntry?.momChange !== undefined && (
                <span
                  className={`text-[10px] font-semibold ${
                    selectedEntry.momChange >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  ({selectedEntry.momChange >= 0 ? '+' : ''}{selectedEntry.momChange}%)
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Chart Area: Pinned Left Y-Axis + Horizontally Scrollable Canvas */}
      {monthlyData.length > 0 ? (
        <div className="relative flex items-stretch">
          {/* Pinned Y-Axis Column (exact same Recharts geometry so grid lines align 1:1) */}
          <div className="w-[52px] flex-shrink-0 select-none bg-white dark:bg-gray-800 z-10">
            <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
              <ComposedChart
                data={monthlyData.slice(0, 1)}
                margin={{ top: CHART_MARGIN.top, right: 0, left: 0, bottom: CHART_MARGIN.bottom }}
              >
                <XAxis
                  dataKey="shortName"
                  height={X_AXIS_HEIGHT}
                  tick={false}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  width={52}
                  domain={[0, yMax]}
                  ticks={yTicks}
                  tick={{ fontSize: 11, fill: '#9ca3af', fontWeight: 500 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={formatAxisTick}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          {/* Scrollable Plot Viewport */}
          <div className="relative flex-1 min-w-0">
            {/* Subtle Left/Right Scroll Shadow Fades */}
            {canScrollLeft && (
              <div className="pointer-events-none absolute left-0 top-0 bottom-3 w-6 bg-gradient-to-r from-white dark:from-gray-800 to-transparent z-10" />
            )}
            {canScrollRight && (
              <div className="pointer-events-none absolute right-0 top-0 bottom-3 w-6 bg-gradient-to-l from-white dark:from-gray-800 to-transparent z-10" />
            )}

            <div
              ref={scrollRef}
              onScroll={updateScrollIndicators}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUpOrLeave}
              onMouseLeave={handleMouseUpOrLeave}
              className="overflow-x-auto pb-1.5 cursor-grab active:cursor-grabbing"
            >
              <div
                style={{
                  width: `${canvasWidthPercent}%`,
                  minWidth: `${canvasMinWidthPx}px`,
                  height: `${CHART_HEIGHT}px`
                }}
              >
                <ResponsiveContainer width="100%" height="100%">
                  {chartType === 'bars' ? (
                    <ComposedChart
                      data={monthlyData}
                      margin={CHART_MARGIN}
                      barGap="-100%"
                      onClick={(state) => {
                        if (state?.activePayload?.length) {
                          handlePointSelect(state.activePayload[0].payload)
                        }
                      }}
                    >
                      <defs>
                        {/* Default Royal Blue -> Indigo Bar Gradient */}
                        <linearGradient id="tutoreeBarDefault" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.95} />
                          <stop offset="100%" stopColor="#6366f1" stopOpacity={0.85} />
                        </linearGradient>
                        {/* Active / Selected Month Emerald -> Cyan Gradient */}
                        <linearGradient id="tutoreeBarActive" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#10b981" stopOpacity={1} />
                          <stop offset="100%" stopColor="#059669" stopOpacity={0.9} />
                        </linearGradient>
                        {/* Subtle Target Track Fill */}
                        <linearGradient id="tutoreeTargetTrack" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#94a3b8" stopOpacity={0.16} />
                          <stop offset="100%" stopColor="#94a3b8" stopOpacity={0.07} />
                        </linearGradient>
                      </defs>

                      <CartesianGrid
                        vertical={false}
                        strokeDasharray="4 4"
                        stroke="#94a3b8"
                        strokeOpacity={0.2}
                      />

                      <XAxis
                        dataKey="shortName"
                        height={X_AXIS_HEIGHT}
                        tick={renderCustomXTick}
                        axisLine={{ stroke: '#94a3b8', strokeOpacity: 0.25 }}
                        tickLine={false}
                        interval={0}
                      />

                      <YAxis hide domain={[0, yMax]} ticks={yTicks} />

                      <Tooltip
                        content={<RichChartTooltip />}
                        cursor={{ fill: '#6366f1', opacity: 0.06, radius: 8 }}
                      />

                      {avgCollected > 0 && (
                        <ReferenceLine
                          y={avgCollected}
                          stroke="#818cf8"
                          strokeDasharray="3 3"
                          strokeOpacity={0.65}
                        />
                      )}

                      {/* Background Target / Expected Capsule Bar */}
                      <Bar
                        dataKey="expected"
                        barSize={30}
                        radius={[9, 9, 4, 4]}
                        fill="url(#tutoreeTargetTrack)"
                        isAnimationActive={false}
                      />

                      {/* Foreground Collected Gradient Capsule Bar */}
                      <Bar
                        dataKey="collected"
                        barSize={30}
                        radius={[9, 9, 4, 4]}
                        onClick={handlePointSelect}
                        className="cursor-pointer"
                      >
                        {monthlyData.map((entry) => {
                          const isSelected =
                            entry.month === selectedMonth && entry.year === selectedYear
                          return (
                            <Cell
                              key={entry.key}
                              fill={
                                isSelected
                                  ? 'url(#tutoreeBarActive)'
                                  : 'url(#tutoreeBarDefault)'
                              }
                            />
                          )
                        })}
                      </Bar>

                      {/* Smooth Trend Trajectory Overlay Line */}
                      <Line
                        type="monotone"
                        dataKey="collected"
                        stroke="#38bdf8"
                        strokeWidth={2}
                        dot={{ r: 3, fill: '#0ea5e9', strokeWidth: 1.5, stroke: '#ffffff' }}
                        activeDot={{ r: 5, fill: '#10b981', stroke: '#ffffff', strokeWidth: 2 }}
                      />
                    </ComposedChart>
                  ) : (
                    <AreaChart
                      data={monthlyData}
                      margin={CHART_MARGIN}
                      onClick={(state) => {
                        if (state?.activePayload?.length) {
                          handlePointSelect(state.activePayload[0].payload)
                        }
                      }}
                    >
                      <defs>
                        <linearGradient id="tutoreeAreaCollected" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.42} />
                          <stop offset="65%" stopColor="#6366f1" stopOpacity={0.14} />
                          <stop offset="100%" stopColor="#6366f1" stopOpacity={0.0} />
                        </linearGradient>
                        <linearGradient id="tutoreeAreaExpected" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#94a3b8" stopOpacity={0.18} />
                          <stop offset="100%" stopColor="#94a3b8" stopOpacity={0.0} />
                        </linearGradient>
                      </defs>

                      <CartesianGrid
                        vertical={false}
                        strokeDasharray="4 4"
                        stroke="#94a3b8"
                        strokeOpacity={0.2}
                      />

                      <XAxis
                        dataKey="shortName"
                        height={X_AXIS_HEIGHT}
                        tick={renderCustomXTick}
                        axisLine={{ stroke: '#94a3b8', strokeOpacity: 0.25 }}
                        tickLine={false}
                        interval={0}
                      />

                      <YAxis hide domain={[0, yMax]} ticks={yTicks} />

                      <Tooltip content={<RichChartTooltip />} />

                      {avgCollected > 0 && (
                        <ReferenceLine
                          y={avgCollected}
                          stroke="#818cf8"
                          strokeDasharray="3 3"
                          strokeOpacity={0.65}
                        />
                      )}

                      <Area
                        type="monotone"
                        dataKey="expected"
                        stroke="#94a3b8"
                        strokeWidth={1.5}
                        strokeDasharray="4 4"
                        fill="url(#tutoreeAreaExpected)"
                      />

                      <Area
                        type="monotone"
                        dataKey="collected"
                        stroke="#3b82f6"
                        strokeWidth={2.75}
                        fill="url(#tutoreeAreaCollected)"
                        dot={(dotProps) => {
                          const { cx, cy, payload } = dotProps
                          if (cx === undefined || cy === undefined) return null
                          const isSelected =
                            payload.month === selectedMonth && payload.year === selectedYear
                          return (
                            <circle
                              key={payload.key}
                              cx={cx}
                              cy={cy}
                              r={isSelected ? 5.5 : 3.5}
                              fill={isSelected ? '#10b981' : '#3b82f6'}
                              stroke="#ffffff"
                              strokeWidth={2}
                              className="cursor-pointer"
                            />
                          )
                        }}
                        activeDot={{ r: 6, fill: '#10b981', stroke: '#ffffff', strokeWidth: 2 }}
                      />
                    </AreaChart>
                  )}
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-center h-[285px]">
          <p className="text-sm text-gray-400">No collection data yet</p>
        </div>
      )}

      {/* Legend Footer */}
      <div className="mt-3 pt-2.5 border-t border-gray-100 dark:border-gray-700/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-400 dark:text-gray-500">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-gradient-to-b from-blue-500 to-indigo-500" />
            Collected
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
            Selected Month
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-slate-300/60 dark:bg-slate-600/60" />
            Expected Target
          </span>
          {avgCollected > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 border-t border-dashed border-indigo-400" />
              Avg
            </span>
          )}
        </div>
        <span>Showing 6 months per view · Scroll for full history</span>
      </div>
    </div>
  )
}
