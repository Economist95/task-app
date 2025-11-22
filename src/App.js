import React, { useState, useEffect, useMemo } from "react";
import {
  Plus,
  Trash2,
  Check,
  Circle,
  Search,
  Calendar,
  Tag,
  Flag,
  X,
  Layout,
  ListTodo,
  Trophy,
  Clock,
  Sparkles,
  Wand2,
  Loader2,
  ChevronRight,
  BarChart3,
  Home,
  Settings,
} from "lucide-react";

// --- Gemini API Configuration ---
const apiKey = "";

// Helper: Exponential Backoff Fetcher
const fetchWithBackoff = async (url, options, retries = 3, delay = 1000) => {
  try {
    const response = await fetch(url, options);
    if (!response.ok && response.status === 429 && retries > 0) {
      throw new Error("Rate limited");
    }
    return response;
  } catch (err) {
    if (retries > 0) {
      await new Promise((resolve) => setTimeout(resolve, delay));
      return fetchWithBackoff(url, options, retries - 1, delay * 2);
    }
    throw err;
  }
};

// --- Components ---

// iOS-style Segmented Control
const SegmentedControl = ({ options, selected, onChange }) => (
  <div className="bg-gray-200/80 p-1 rounded-lg flex relative">
    {options.map((opt) => (
      <button
        key={opt.value}
        onClick={() => onChange(opt.value)}
        className={`flex-1 text-[13px] font-semibold py-1.5 rounded-[7px] transition-all duration-200 ${
          selected === opt.value
            ? "bg-white text-black shadow-sm"
            : "text-gray-500 hover:text-gray-700"
        }`}
      >
        {opt.label}
      </button>
    ))}
  </div>
);

// iOS Bottom Sheet Modal
const Sheet = ({ isOpen, onClose, children }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />
      <div className="relative w-full max-w-md bg-gray-100 rounded-t-[2rem] shadow-2xl overflow-hidden animate-in slide-in-from-bottom duration-300">
        <div className="w-12 h-1.5 bg-gray-300 rounded-full mx-auto mt-3 mb-6" />
        <div className="px-6 pb-10 max-h-[85vh] overflow-y-auto">
          {children}
        </div>
      </div>
    </div>
  );
};

export default function App() {
  // --- State ---
  const [tasks, setTasks] = useState(() => {
    const saved = localStorage.getItem("ios_taskmaster_data");
    return saved
      ? JSON.parse(saved)
      : [
          {
            id: 1,
            text: "Swipe or tap to complete",
            category: "Personal",
            priority: "low",
            completed: false,
            createdAt: Date.now(),
          },
          {
            id: 2,
            text: "Tap the + button to add tasks",
            category: "Work",
            priority: "high",
            completed: false,
            createdAt: Date.now(),
          },
        ];
  });

  const [activeTab, setActiveTab] = useState("tasks"); // tasks, insights
  const [isSheetOpen, setIsSheetOpen] = useState(false);

  // Task Form State
  const [newTask, setNewTask] = useState("");
  const [category, setCategory] = useState("Personal");
  const [priority, setPriority] = useState("medium");

  // Filter State
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState("active"); // all, active, completed

  // AI State
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [breakingDownId, setBreakingDownId] = useState(null);

  // --- Effects ---
  useEffect(() => {
    localStorage.setItem("ios_taskmaster_data", JSON.stringify(tasks));
  }, [tasks]);

  // --- Derived State ---
  const filteredTasks = useMemo(() => {
    return tasks
      .filter((t) => {
        if (filter === "active") return !t.completed;
        if (filter === "completed") return t.completed;
        return true;
      })
      .filter((t) => t.text.toLowerCase().includes(searchQuery.toLowerCase()))
      .sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        const pMap = { high: 3, medium: 2, low: 1 };
        if (pMap[a.priority] !== pMap[b.priority])
          return pMap[b.priority] - pMap[a.priority];
        return b.createdAt - a.createdAt;
      });
  }, [tasks, filter, searchQuery]);

  const stats = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.completed).length;
    const percentage = total === 0 ? 0 : Math.round((completed / total) * 100);
    return { total, completed, percentage };
  }, [tasks]);

  // --- Handlers ---

  const handleEnhanceTask = async () => {
    if (!newTask.trim()) return;
    setIsEnhancing(true);
    try {
      const prompt = `Rewrite this task to be actionable and concise (max 12 words). Task: "${newTask}"`;
      const response = await fetchWithBackoff(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
        }
      );
      const data = await response.json();
      const enhanced = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (enhanced) setNewTask(enhanced.trim());
    } catch (error) {
      console.error(error);
    } finally {
      setIsEnhancing(false);
    }
  };

  const handleBreakdown = async (task) => {
    setBreakingDownId(task.id);
    try {
      const prompt = `Break down "${task.text}" into 3 smaller subtasks. Return strictly JSON array of strings.`;
      const response = await fetchWithBackoff(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json" },
          }),
        }
      );
      const data = await response.json();
      const subtasks = JSON.parse(data.candidates[0].content.parts[0].text);
      if (Array.isArray(subtasks)) {
        const newTasks = subtasks.map((t, i) => ({
          id: Date.now() + i,
          text: t,
          category: task.category,
          priority: task.priority,
          completed: false,
          createdAt: Date.now() + i,
        }));
        setTasks((p) => [...newTasks, ...p]);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setBreakingDownId(null);
    }
  };

  const addTask = (e) => {
    e.preventDefault();
    if (!newTask.trim()) return;
    setTasks([
      {
        id: Date.now(),
        text: newTask.trim(),
        category,
        priority,
        completed: false,
        createdAt: Date.now(),
      },
      ...tasks,
    ]);
    setNewTask("");
    setIsSheetOpen(false);
  };

  const toggleTask = (id) =>
    setTasks(
      tasks.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t))
    );
  const deleteTask = (id) => setTasks(tasks.filter((t) => t.id !== id));

  const getPriorityColor = (p) => {
    switch (p) {
      case "high":
        return "text-red-500 bg-red-50";
      case "medium":
        return "text-amber-500 bg-amber-50";
      case "low":
        return "text-blue-500 bg-blue-50";
      default:
        return "text-gray-500 bg-gray-50";
    }
  };

  // --- Views ---

  const TasksView = () => (
    <div className="pb-32 pt-28 px-4">
      <div className="space-y-4">
        {/* Search Bar */}
        <div className="relative group">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <Search size={16} className="text-gray-400" />
          </div>
          <input
            type="text"
            className="block w-full pl-10 pr-3 py-2 rounded-xl bg-gray-200/60 border-none text-sm placeholder-gray-500 focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all"
            placeholder="Search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        {/* Segmented Control */}
        <SegmentedControl
          options={[
            { label: "All", value: "all" },
            { label: "Active", value: "active" },
            { label: "Done", value: "completed" },
          ]}
          selected={filter}
          onChange={setFilter}
        />

        {/* List */}
        <div className="space-y-3 mt-2">
          {filteredTasks.length > 0 ? (
            <div className="bg-white rounded-2xl overflow-hidden shadow-sm border border-gray-100">
              {filteredTasks.map((task, idx) => (
                <div
                  key={task.id}
                  className={`
                    relative flex items-center p-4 bg-white active:bg-gray-50 transition-colors
                    ${
                      idx !== filteredTasks.length - 1
                        ? "border-b border-gray-100"
                        : ""
                    }
                  `}
                >
                  <button
                    onClick={() => toggleTask(task.id)}
                    className={`w-6 h-6 rounded-full border-2 mr-4 flex items-center justify-center transition-all duration-300 ${
                      task.completed
                        ? "bg-blue-500 border-blue-500"
                        : "border-gray-300"
                    }`}
                  >
                    {task.completed && (
                      <Check size={14} className="text-white" />
                    )}
                  </button>

                  <div
                    className="flex-1 min-w-0"
                    onClick={() => toggleTask(task.id)}
                  >
                    <h3
                      className={`text-[15px] font-medium leading-snug ${
                        task.completed
                          ? "text-gray-400 line-through decoration-gray-300"
                          : "text-gray-900"
                      }`}
                    >
                      {task.text}
                    </h3>
                    <div className="flex items-center gap-2 mt-1">
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${getPriorityColor(
                          task.priority
                        )} uppercase tracking-wide`}
                      >
                        {task.priority}
                      </span>
                      <span className="text-[11px] text-gray-400 flex items-center gap-1">
                        {task.category}
                      </span>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-1 ml-2">
                    {!task.completed && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleBreakdown(task);
                        }}
                        disabled={breakingDownId === task.id}
                        className="p-2 text-indigo-500 active:opacity-50 transition-opacity"
                      >
                        {breakingDownId === task.id ? (
                          <Loader2 size={20} className="animate-spin" />
                        ) : (
                          <Sparkles size={20} />
                        )}
                      </button>
                    )}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteTask(task.id);
                      }}
                      className="p-2 text-gray-300 hover:text-red-500 active:opacity-50 transition-colors"
                    >
                      <Trash2 size={20} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-20 text-gray-400">
              <ListTodo size={48} className="opacity-20 mb-4" />
              <p className="text-base font-medium">No tasks found</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const InsightsView = () => (
    <div className="pb-32 pt-28 px-4 space-y-6">
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-blue-50 rounded-full mb-4 text-blue-600">
          <Trophy size={32} />
        </div>
        <h2 className="text-3xl font-bold text-gray-900 mb-1">
          {stats.percentage}%
        </h2>
        <p className="text-gray-500 text-sm font-medium uppercase tracking-wide">
          Completion Rate
        </p>
        <div className="w-full bg-gray-100 h-2 rounded-full mt-6 overflow-hidden">
          <div
            className="bg-blue-500 h-full rounded-full transition-all duration-1000 ease-out"
            style={{ width: `${stats.percentage}%` }}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100">
          <div className="text-2xl font-bold text-emerald-600 mb-1">
            {stats.completed}
          </div>
          <div className="text-xs text-gray-400 font-medium uppercase">
            Done
          </div>
        </div>
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100">
          <div className="text-2xl font-bold text-gray-900 mb-1">
            {stats.total - stats.completed}
          </div>
          <div className="text-xs text-gray-400 font-medium uppercase">
            Pending
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F2F2F7] font-sans text-gray-900 selection:bg-blue-200">
      {/* iOS Header */}
      <header className="fixed top-0 left-0 right-0 bg-[#F2F2F7]/80 backdrop-blur-xl border-b border-gray-200/50 z-40 pt-safe-top transition-all duration-300">
        <div className="px-4 h-14 flex items-center justify-between max-w-3xl mx-auto">
          <h1 className="text-[34px] font-bold tracking-tight text-black">
            {activeTab === "tasks" ? "TaskMaster" : "Insights"}
          </h1>
          <div className="flex items-center gap-3">
            {/* Avatar placeholder */}
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-white flex items-center justify-center text-xs font-bold shadow-sm">
              TM
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-3xl mx-auto min-h-screen">
        {activeTab === "tasks" ? <TasksView /> : <InsightsView />}
      </main>

      {/* Floating Action Button (iOS Add) */}
      <div className="fixed bottom-24 right-6 z-40 md:hidden">
        <button
          onClick={() => setIsSheetOpen(true)}
          className="w-14 h-14 bg-blue-600 rounded-full shadow-lg shadow-blue-600/30 text-white flex items-center justify-center active:scale-95 transition-transform"
        >
          <Plus size={28} />
        </button>
      </div>

      {/* iOS Bottom Tab Bar */}
      <nav className="fixed bottom-0 left-0 right-0 bg-[#F9F9F9]/90 backdrop-blur-xl border-t border-gray-200 pb-safe-bottom z-50">
        <div className="flex justify-around items-center h-16 max-w-3xl mx-auto px-2">
          <button
            onClick={() => setActiveTab("tasks")}
            className={`flex flex-col items-center justify-center w-full h-full space-y-1 ${
              activeTab === "tasks" ? "text-blue-600" : "text-gray-400"
            }`}
          >
            <Home
              size={24}
              className={activeTab === "tasks" ? "fill-current" : ""}
            />
            <span className="text-[10px] font-medium">Tasks</span>
          </button>

          {/* Center Add Button (Desktop/Tablet) */}
          <div className="hidden md:flex -mt-8">
            <button
              onClick={() => setIsSheetOpen(true)}
              className="w-14 h-14 bg-blue-600 rounded-full shadow-lg shadow-blue-600/30 text-white flex items-center justify-center hover:bg-blue-700 transition-colors"
            >
              <Plus size={28} />
            </button>
          </div>

          <button
            onClick={() => setActiveTab("insights")}
            className={`flex flex-col items-center justify-center w-full h-full space-y-1 ${
              activeTab === "insights" ? "text-blue-600" : "text-gray-400"
            }`}
          >
            <BarChart3
              size={24}
              className={activeTab === "insights" ? "fill-current" : ""}
            />
            <span className="text-[10px] font-medium">Insights</span>
          </button>
        </div>
      </nav>

      {/* Add Task Sheet */}
      <Sheet isOpen={isSheetOpen} onClose={() => setIsSheetOpen(false)}>
        <h2 className="text-2xl font-bold mb-6">New Task</h2>
        <form onSubmit={addTask} className="space-y-6">
          <div className="space-y-2">
            <div className="flex justify-between">
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                Description
              </label>
              <button
                type="button"
                onClick={handleEnhanceTask}
                disabled={isEnhancing || !newTask}
                className="text-xs font-semibold text-blue-600 flex items-center gap-1 disabled:opacity-50"
              >
                {isEnhancing ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : (
                  <Wand2 size={12} />
                )}
                Magic Enhance
              </button>
            </div>
            <div className="relative">
              <textarea
                value={newTask}
                onChange={(e) => setNewTask(e.target.value)}
                placeholder="What needs doing?"
                rows={3}
                className="w-full bg-white border-none rounded-xl p-4 text-lg shadow-sm focus:ring-0 placeholder:text-gray-400 resize-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                Priority
              </label>
              <div className="bg-white rounded-xl p-1 flex shadow-sm">
                {["low", "medium", "high"].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriority(p)}
                    className={`flex-1 py-2 rounded-lg text-xs font-bold capitalize transition-all ${
                      priority === p
                        ? p === "high"
                          ? "bg-red-100 text-red-600"
                          : p === "medium"
                          ? "bg-amber-100 text-amber-600"
                          : "bg-blue-100 text-blue-600"
                        : "text-gray-400 hover:bg-gray-50"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-white border-none rounded-xl py-3 px-4 shadow-sm text-sm font-medium focus:ring-0"
              >
                <option>Personal</option>
                <option>Work</option>
                <option>Shopping</option>
                <option>Health</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={!newTask.trim()}
            className="w-full bg-blue-600 text-white font-bold text-[17px] py-4 rounded-xl shadow-lg shadow-blue-600/20 active:scale-[0.98] transition-transform disabled:opacity-50 disabled:scale-100"
          >
            Add Task
          </button>
        </form>
      </Sheet>
    </div>
  );
}
