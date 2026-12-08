import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Bot,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  Command,
  Filter,
  Eye,
  EyeOff,
  LayoutDashboard,
  ListTodo,
  LoaderCircle,
  LogOut,
  Menu,
  MessageCircle,
  MoreHorizontal,
  Plus,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Sun,
  Moon,
  Users,
  X,
} from "lucide-react";
import { apiUrl, request } from "./api.js";

const STATUSES = ["TODO", "IN_PROGRESS", "IN_REVIEW", "BLOCKED", "COMPLETED"];
const EDITABLE_STATUSES = ["TODO", "IN_PROGRESS", "IN_REVIEW", "BLOCKED", "COMPLETED"];
const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"];
const TOKEN_KEY = "orbit_session_token";
const USER_KEY = "orbit_session_user";

const statusNames = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  IN_REVIEW: "In review",
  BLOCKED: "Blocked",
  COMPLETED: "Completed",
};

const priorityNames = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  URGENT: "Urgent",
};

function initials(name = "") {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

function formatDate(value, options = { month: "short", day: "numeric" }) {
  if (!value) return "No due date";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "No due date";
  return new Intl.DateTimeFormat("en", options).format(date);
}

function isOverdue(task) {
  return task.dueDate && new Date(task.dueDate).getTime() < Date.now() && task.status !== "COMPLETED";
}

function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem("orbit_theme") === "dark" ? "dark" : "light");
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || "");
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || "null");
    } catch {
      return null;
    }
  });
  const [ready, setReady] = useState(false);
  const [view, setView] = useState("overview");
  const [tasks, setTasks] = useState([]);
  const [users, setUsers] = useState([]);
  const [filters, setFilters] = useState({ search: "", status: "", priority: "" });
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1, limit: 50 });
  const [taskModal, setTaskModal] = useState(null);
  const [activeTask, setActiveTask] = useState(null);
  const [toast, setToast] = useState(null);
  const [busy, setBusy] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [apiOnline, setApiOnline] = useState(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("orbit_theme", theme);
  }, [theme]);

  const notify = useCallback((message, tone = "success") => {
    setToast({ message, tone });
    window.clearTimeout(notify.timeout);
    notify.timeout = window.setTimeout(() => setToast(null), 4200);
  }, []);

  const signOut = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setToken("");
    setUser(null);
    setTasks([]);
    setUsers([]);
    setActiveTask(null);
    setView("overview");
  }, []);

  const loadTasks = useCallback(async (currentToken, currentFilters = filters, currentPage = page) => {
    const result = await request("/tasks", {
      token: currentToken,
      query: { page: currentPage, limit: 50, ...currentFilters },
    });
    setTasks(result.data || []);
    const nextPagination = result.pagination || {
      total: result.data?.length || 0,
      page: currentPage,
      totalPages: 1,
      limit: 50,
    };
    setPagination(nextPagination);
    if (currentPage > Math.max(nextPagination.totalPages, 1)) {
      setPage(Math.max(nextPagination.totalPages, 1));
    }
  }, [filters, page]);

  const loadUsers = useCallback(async (currentToken, currentUser = user) => {
    if (!["ADMIN", "MANAGER"].includes(currentUser?.role)) {
      setUsers([]);
      return;
    }
    const result = await request("/users", { token: currentToken });
    setUsers(result.data || []);
  }, [user]);

  const refreshWorkspace = useCallback(async (currentToken = token, currentUser = user) => {
    const results = await Promise.allSettled([
      loadTasks(currentToken),
      loadUsers(currentToken, currentUser),
      request("/health"),
    ]);
    setApiOnline(results[2].status === "fulfilled");
    const failure = results.slice(0, 2).find((result) => result.status === "rejected");
    if (failure) notify(failure.reason.message, "error");
  }, [loadTasks, loadUsers, notify, token, user]);

  useEffect(() => {
    if (!token) {
      setReady(true);
      return;
    }
    let active = true;
    request("/auth/me", { token })
      .then(async (result) => {
        if (!active) return;
        const authenticatedUser = result.data.user;
        setUser(authenticatedUser);
        localStorage.setItem(USER_KEY, JSON.stringify(authenticatedUser));
        const outcomes = await Promise.allSettled([
          request("/tasks", { token, query: { page: 1, limit: 50 } }),
          ["ADMIN", "MANAGER"].includes(authenticatedUser.role)
            ? request("/users", { token })
            : Promise.resolve({ data: [] }),
          request("/health"),
        ]);
        if (!active) return;
        if (outcomes[0].status === "fulfilled") {
          setTasks(outcomes[0].value.data || []);
          setPagination(outcomes[0].value.pagination || { total: 0, page: 1, totalPages: 1, limit: 50 });
        }
        if (outcomes[1].status === "fulfilled") setUsers(outcomes[1].value.data || []);
        setApiOnline(outcomes[2].status === "fulfilled");
        const failure = outcomes.slice(0, 2).find((outcome) => outcome.status === "rejected");
        if (failure) notify(failure.reason.message, "error");
        setReady(true);
      })
      .catch((error) => {
        if (!active) return;
        if (error.status === 401 || error.status === 403) signOut();
        else notify(error.message, "error");
        setReady(true);
      });
    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    if (!token || !user) return;
    const timeout = window.setTimeout(() => {
      loadTasks(token, filters, page).catch((error) => notify(error.message, "error"));
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [filters, page, token, user, loadTasks, notify]);

  const visibleTasks = tasks;
  const completedTasks = visibleTasks.filter((task) => task.status === "COMPLETED").length;
  const inProgressTasks = visibleTasks.filter((task) => task.status === "IN_PROGRESS").length;
  const overdueTasks = visibleTasks.filter(isOverdue).length;
  const canManage = ["ADMIN", "MANAGER"].includes(user?.role);

  const navigate = (nextView) => {
    if (nextView !== view) setPage(1);
    setView(nextView);
    setMobileNav(false);
  };

  async function handleAuth(mode, values) {
    setBusy(true);
    try {
      const result = await request(`/auth/${mode}`, { method: "POST", body: values });
      if (mode === "register") {
        notify("Account created. You can now sign in.");
        return;
      }
      const newToken = result.data.token;
      const newUser = result.data.user;
      localStorage.setItem(TOKEN_KEY, newToken);
      localStorage.setItem(USER_KEY, JSON.stringify(newUser));
      setToken(newToken);
      setUser(newUser);
      setReady(false);
    } catch (error) {
      notify(error.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function openTask(task) {
    setActiveTask({ loading: true, task });
    try {
      const [taskResult, commentsResult] = await Promise.all([
        request(`/tasks/${task.id}`, { token }),
        request(`/tasks/${task.id}/comments`, { token, query: { page: 1, limit: 50 } }),
      ]);
      setActiveTask({ task: taskResult.data, comments: commentsResult.data || [] });
    } catch (error) {
      setActiveTask(null);
      notify(error.message, "error");
    }
  }

  async function saveTask(values, existingTask) {
    setBusy(true);
    try {
      let saved;
      if (!existingTask) {
        const result = await request("/tasks", { token, method: "POST", body: values });
        saved = result.data;
      } else {
        const { assignedToId, ...taskFields } = values;
        const result = await request(`/tasks/${existingTask.id}`, {
          token,
          method: "PATCH",
          body: taskFields,
        });
        saved = result.data;
        if (assignedToId && assignedToId !== existingTask.assignedToId) {
          const assignment = await request(`/tasks/${existingTask.id}/assign`, {
            token,
            method: "PATCH",
            body: { assignedToId },
          });
          saved = assignment.data;
        }
      }
      setTaskModal(null);
      await refreshWorkspace();
      notify(existingTask ? "Task updated successfully." : "Task created successfully.");
      if (activeTask?.task?.id === saved?.id) openTask(saved);
    } catch (error) {
      notify(error.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function updateStatus(task, status) {
    try {
      await request(`/tasks/${task.id}/status`, { token, method: "PATCH", body: { status } });
      await refreshWorkspace();
      if (activeTask?.task?.id === task.id) openTask(task);
      notify("Task status updated.");
    } catch (error) {
      notify(error.message, "error");
    }
  }

  async function deleteTask(task) {
    if (!window.confirm(`Delete "${task.title}"? This will permanently remove its comments and activity.`)) return;
    try {
      await request(`/tasks/${task.id}`, { token, method: "DELETE" });
      setActiveTask(null);
      await refreshWorkspace();
      notify("Task deleted.");
    } catch (error) {
      notify(error.message, "error");
    }
  }

  async function updateProfile(values) {
    try {
      const result = await request(`/users/${user.id}`, {
        token,
        method: "PATCH",
        body: values,
      });
      const updated = { ...user, ...result.data };
      setUser(updated);
      localStorage.setItem(USER_KEY, JSON.stringify(updated));
      await loadUsers(token);
      notify("Profile saved.");
    } catch (error) {
      notify(error.message, "error");
      throw error;
    }
  }

  async function manageUser(member, action, payload) {
    try {
      await request(`/users/${member.id}${action}`, {
        token,
        method: "PATCH",
        ...(payload ? { body: payload } : {}),
      });
      await loadUsers(token);
      notify("Team member updated.");
    } catch (error) {
      notify(error.message, "error");
    }
  }

  async function addComment(taskId, content) {
    try {
      await request(`/tasks/${taskId}/comments`, { token, method: "POST", body: { content } });
      await openTask(activeTask.task);
      await refreshWorkspace();
    } catch (error) {
      notify(error.message, "error");
      throw error;
    }
  }

  async function changeComment(comment, content, remove = false) {
    try {
      if (remove) {
        await request(`/comments/${comment.id}`, { token, method: "DELETE" });
      } else {
        await request(`/comments/${comment.id}`, { token, method: "PATCH", body: { content } });
      }
      await openTask(activeTask.task);
      notify(remove ? "Comment deleted." : "Comment updated.");
    } catch (error) {
      notify(error.message, "error");
      throw error;
    }
  }

  async function runAI(taskId, action) {
    const result = await request(`/ai/tasks/${taskId}/${action}`, { token, method: "POST" });
    return result.data;
  }

  if (!ready) {
    return <div className="boot-screen"><div className="brand-mark">o</div><LoaderCircle className="spin" size={22} />Connecting to your workspace</div>;
  }
  if (!token || !user) return <AuthScreen onSubmit={handleAuth} busy={busy} theme={theme} onToggleTheme={() => setTheme((current) => current === "light" ? "dark" : "light")} />;

  return (
    <div className="app-shell">
      {mobileNav && <button aria-label="Close navigation" className="nav-scrim" onClick={() => setMobileNav(false)} />}
      <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark">o</div>
          <span>orbit<span className="brand-dot">.</span></span>
          <button className="icon-btn sidebar-close" aria-label="Close navigation" onClick={() => setMobileNav(false)}><X size={18} /></button>
        </div>
        <div className="workspace-switcher">
          <div className="workspace-glyph">N</div>
          <div className="workspace-copy"><strong>Northstar Studio</strong><span>Workspace</span></div>
          <ChevronDown size={15} />
        </div>
        <div className="nav-caption">WORKSPACE</div>
        <nav className="primary-nav">
          <NavItem icon={LayoutDashboard} label="Overview" active={view === "overview"} onClick={() => navigate("overview")} />
          <NavItem icon={ListTodo} label="My tasks" active={view === "tasks"} onClick={() => navigate("tasks")} count={tasks.filter((task) => task.status !== "COMPLETED").length} />
          {canManage && <NavItem icon={Users} label="Team" active={view === "team"} onClick={() => navigate("team")} />}
        </nav>
        <div className="nav-caption nav-caption-spaced">YOUR SPACE</div>
        <nav className="primary-nav">
          <NavItem icon={Settings2} label="My profile" active={view === "profile"} onClick={() => navigate("profile")} />
        </nav>
        <div className="sidebar-bottom">
          <a className="help-link" href={`${apiUrl.replace(/\/api$/, "")}/api-docs`} target="_blank" rel="noreferrer">
            <CircleHelp size={17} /><span>API documentation</span><ArrowUpRight size={14} />
          </a>
          <div className="sidebar-status">
            <span className={`status-pulse ${apiOnline ? "online" : apiOnline === false ? "offline" : ""}`} />
            <span>{apiOnline ? "API connected" : apiOnline === false ? "API unavailable" : "Checking API"}</span>
            <span className="status-version">v1.0</span>
          </div>
          <button className="user-switch" onClick={() => navigate("profile")}>
            <Avatar name={user.name} size="small" />
            <span className="user-switch-copy"><strong>{user.name}</strong><span>{roleLabel(user.role)}</span></span>
            <MoreHorizontal size={19} />
          </button>
        </div>
      </aside>

      <main className="main-shell">
        <header className="topbar">
          <button className="icon-btn mobile-menu" aria-label="Open navigation" onClick={() => setMobileNav(true)}><Menu size={21} /></button>
          <div className="breadcrumb"><span>Northstar Studio</span><ChevronRight size={14} /><strong>{viewLabel(view)}</strong></div>
          <div className="topbar-right">
            <div className="today-date"><CalendarDays size={15} />{formatDate(new Date(), { weekday: "short", month: "short", day: "numeric" })}</div>
            <button className="icon-btn theme-toggle" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`} title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`} onClick={() => setTheme((current) => current === "light" ? "dark" : "light")}>{theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}</button>
            <div className="topbar-divider" />
            <button className="topbar-avatar" aria-label="Open profile" onClick={() => navigate("profile")}><Avatar name={user.name} size="small" /></button>
          </div>
        </header>

        <div className="page-content">
          {view === "overview" && (
            <Overview
              user={user}
              tasks={visibleTasks}
              completed={completedTasks}
              inProgress={inProgressTasks}
              overdue={overdueTasks}
              canManage={canManage}
              onCreate={() => setTaskModal({ mode: "create" })}
              onOpen={openTask}
              onViewTasks={() => navigate("tasks")}
              onRefresh={() => refreshWorkspace()}
            />
          )}
          {view === "tasks" && (
            <TasksView
              user={user}
              tasks={visibleTasks}
              users={users}
              pagination={pagination}
              page={page}
              setPage={setPage}
              filters={filters}
              setFilters={(nextFilters) => { setPage(1); setFilters(nextFilters); }}
              canManage={canManage}
              onCreate={() => setTaskModal({ mode: "create" })}
              onOpen={openTask}
              onStatus={updateStatus}
            />
          )}
          {view === "team" && canManage && (
            <TeamView
              user={user}
              users={users}
              tasks={tasks}
              token={token}
              onManage={manageUser}
              onRefresh={() => loadUsers(token)}
            />
          )}
          {view === "profile" && <ProfileView user={user} onSave={updateProfile} onSignOut={signOut} />}
          <footer className="page-footer"><span>Made for teams that move work forward.</span><span>Orbit workspace · <a href={`${apiUrl.replace(/\/api$/, "")}/api-docs`} target="_blank" rel="noreferrer">API docs <ArrowUpRight size={12} /></a></span></footer>
        </div>
      </main>

      {taskModal && (
        <TaskForm
          task={taskModal.mode === "edit" ? taskModal.task : null}
          users={users}
          busy={busy}
          onClose={() => setTaskModal(null)}
          onSave={saveTask}
        />
      )}
      {activeTask && (
        <TaskDrawer
          state={activeTask}
          user={user}
          canManage={canManage}
          onClose={() => setActiveTask(null)}
          onEdit={(task) => setTaskModal({ mode: "edit", task })}
          onDelete={deleteTask}
          onStatus={updateStatus}
          onComment={addComment}
          onChangeComment={changeComment}
          runAI={runAI}
          notify={notify}
        />
      )}
      {toast && <div className={`toast toast-${toast.tone}`}><span className="toast-icon">{toast.tone === "error" ? <X size={16} /> : <Check size={16} />}</span>{toast.message}<button aria-label="Dismiss notification" onClick={() => setToast(null)}><X size={15} /></button></div>}
    </div>
  );
}

function roleLabel(role) {
  return role ? role.charAt(0) + role.slice(1).toLowerCase() : "";
}

function viewLabel(view) {
  return ({ overview: "Overview", tasks: "My tasks", team: "Team", profile: "My profile" })[view] || "Overview";
}

function Avatar({ name, size = "" }) {
  return <span className={`avatar ${size ? `avatar-${size}` : ""}`} title={name}>{initials(name) || "?"}</span>;
}

function NavItem({ icon: Icon, label, active, onClick, count }) {
  return (
    <button className={`nav-item ${active ? "nav-item-active" : ""}`} onClick={onClick}>
      <Icon size={18} strokeWidth={active ? 2.2 : 1.8} /><span>{label}</span>{count > 0 && <span className="nav-count">{count}</span>}
    </button>
  );
}

function SectionHeading({ eyebrow, title, description, action }) {
  return (
    <div className="section-heading">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}

function Overview({ user, tasks, completed, inProgress, overdue, canManage, onCreate, onOpen, onViewTasks, onRefresh }) {
  const firstName = user.name.split(/\s+/)[0];
  const upcoming = [...tasks]
    .filter((task) => task.dueDate && task.status !== "COMPLETED")
    .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
    .slice(0, 4);
  const completionRate = tasks.length ? Math.round((completed / tasks.length) * 100) : 0;
  const boardStatuses = ["TODO", "IN_PROGRESS", "IN_REVIEW", "COMPLETED"];

  return (
    <>
      <div className="welcome-strip">
        <div className="welcome-icon"><Sparkles size={18} /></div>
        <span>Your team has shipped <strong>{completed} {completed === 1 ? "task" : "tasks"}</strong> so far. Keep the momentum going.</span>
        <button onClick={onRefresh}>Refresh data <ArrowRight size={14} /></button>
      </div>
      <SectionHeading
        eyebrow={formatDate(new Date(), { weekday: "long", month: "long", day: "numeric" }).toUpperCase()}
        title={`Good ${getGreeting()}, ${firstName}.`}
        description="Here’s what’s happening across your workspace today."
        action={canManage && <button className="button button-primary" onClick={onCreate}><Plus size={17} />Create task</button>}
      />
      <div className="metric-grid">
        <MetricCard label="Total tasks" value={tasks.length} note="In your current view" icon={ListTodo} tone="violet" />
        <MetricCard label="In progress" value={inProgress} note="Moving forward" icon={Activity} tone="blue" />
        <MetricCard label="Completed" value={completed} note={`${completionRate}% of visible work`} icon={CheckCheck} tone="green" />
        <MetricCard label="Past due" value={overdue} note={overdue ? "Needs a little attention" : "You're all caught up"} icon={Clock3} tone={overdue ? "orange" : "slate"} />
      </div>

      <div className="overview-grid">
        <section className="panel board-panel">
          <div className="panel-heading">
            <div><h2>Work in motion</h2><p>A quick look at the current task pipeline</p></div>
            <button className="text-button" onClick={onViewTasks}>All tasks <ArrowRight size={14} /></button>
          </div>
          <div className="mini-board">
            {boardStatuses.map((status) => {
              const items = tasks.filter((task) => task.status === status);
              return (
                <div className="mini-column" key={status}>
                  <div className="mini-column-title"><span className={`status-dot status-${status.toLowerCase()}`} />{statusNames[status]}<span className="mini-column-count">{items.length}</span></div>
                  {items.slice(0, 2).map((task) => <TaskMiniCard key={task.id} task={task} onClick={() => onOpen(task)} />)}
                  {!items.length && <div className="mini-empty">No tasks here yet</div>}
                </div>
              );
            })}
          </div>
        </section>
        <section className="panel upcoming-panel">
          <div className="panel-heading">
            <div><h2>Coming up</h2><p>Deadlines on your radar</p></div>
            <CalendarDays className="heading-icon" size={18} />
          </div>
          {upcoming.length ? <div className="upcoming-list">{upcoming.map((task) => <button className="upcoming-item" key={task.id} onClick={() => onOpen(task)}>
            <span className={`upcoming-date ${isOverdue(task) ? "upcoming-late" : ""}`}><strong>{new Date(task.dueDate).getDate()}</strong><small>{formatDate(task.dueDate, { month: "short" }).toUpperCase()}</small></span>
            <span className="upcoming-copy"><strong>{task.title}</strong><small>{isOverdue(task) ? "Past due" : `Due ${formatDate(task.dueDate, { month: "short", day: "numeric" })}`}</small></span>
            <ArrowUpRight size={15} />
          </button>)}</div> : <EmptyState icon={CalendarDays} title="Nothing due soon" text="Tasks with deadlines will appear here." />}
          <div className="focus-card"><span className="focus-icon"><Bot size={17} /></span><span><strong>Need a hand?</strong><small>Ask Orbit AI to summarize a task discussion.</small></span><Sparkles size={15} /></div>
        </section>
      </div>
      <section className="panel recent-panel">
        <div className="panel-heading">
          <div><h2>Recently updated</h2><p>Your latest task activity</p></div>
          <button className="text-button" onClick={onViewTasks}>Open task list <ArrowRight size={14} /></button>
        </div>
        {tasks.length ? <div className="recent-list">{tasks.slice(0, 5).map((task) => <TaskRow key={task.id} task={task} onOpen={() => onOpen(task)} />)}</div> : <EmptyState icon={ListTodo} title="Your workspace is ready" text={canManage ? "Create your first task and start tracking progress." : "No tasks have been assigned to you yet."} />}
      </section>
    </>
  );
}

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "morning";
  if (hour < 18) return "afternoon";
  return "evening";
}

function MetricCard({ label, value, note, icon: Icon, tone }) {
  return <div className="metric-card"><div className={`metric-icon metric-${tone}`}><Icon size={18} /></div><div className="metric-value">{value}</div><div className="metric-label">{label}</div><div className="metric-note">{note}</div><div className={`metric-accent metric-accent-${tone}`} /></div>;
}

function TaskMiniCard({ task, onClick }) {
  return <button className="mini-task" onClick={onClick}>
    <span className={`priority-mark priority-${task.priority.toLowerCase()}`} />
    <strong>{task.title}</strong>
    <span className="mini-task-bottom"><span className={`priority-text priority-text-${task.priority.toLowerCase()}`}>{priorityNames[task.priority]}</span><span>{task.dueDate ? formatDate(task.dueDate) : "No due date"}</span></span>
  </button>;
}

function TasksView({ user, tasks, users, pagination, page, setPage, filters, setFilters, canManage, onCreate, onOpen, onStatus }) {
  const grouped = useMemo(() => STATUSES.map((status) => ({
    status,
    tasks: tasks.filter((task) => task.status === status),
  })), [tasks]);
  const [layout, setLayout] = useState("board");
  const [showFilters, setShowFilters] = useState(false);
  const [assignee, setAssignee] = useState("");

  return (
    <>
      <SectionHeading
        eyebrow={canManage ? "TASK MANAGEMENT" : "YOUR WORK"}
        title="Tasks"
        description={canManage ? "Plan, assign, and keep every piece of work moving." : "Everything on your plate, in one place."}
        action={canManage && <button className="button button-primary" onClick={onCreate}><Plus size={17} />New task</button>}
      />
      <div className="task-toolbar">
        <label className="search-field"><Search size={17} /><input value={filters.search} onChange={(event) => setFilters({ ...filters, search: event.target.value })} placeholder="Search tasks..." /><kbd><Command size={12} /> K</kbd></label>
        <div className="toolbar-actions">
          <button className={`button button-quiet ${showFilters ? "filter-active" : ""}`} onClick={() => setShowFilters(!showFilters)}><Filter size={16} />Filters</button>
          <div className="view-toggle"><button aria-label="Board view" className={layout === "board" ? "view-selected" : ""} onClick={() => setLayout("board")}><LayoutDashboard size={16} /></button><button aria-label="List view" className={layout === "list" ? "view-selected" : ""} onClick={() => setLayout("list")}><ListTodo size={16} /></button></div>
        </div>
      </div>
      {showFilters && <div className="filters-row">
        <label>Status<select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}><option value="">All statuses</option>{STATUSES.map((status) => <option value={status} key={status}>{statusNames[status]}</option>)}</select></label>
        <label>Priority<select value={filters.priority} onChange={(event) => setFilters({ ...filters, priority: event.target.value })}><option value="">All priorities</option>{PRIORITIES.map((priority) => <option value={priority} key={priority}>{priorityNames[priority]}</option>)}</select></label>
        {canManage && <label>Assignee<select value={assignee} onChange={(event) => { setAssignee(event.target.value); setFilters({ ...filters, assignedToId: event.target.value }); }}><option value="">All assignees</option>{users.filter((member) => member.role === "EMPLOYEE").map((member) => <option value={member.id} key={member.id}>{member.name}</option>)}</select></label>}
        {(filters.status || filters.priority || filters.search || filters.assignedToId) && <button className="clear-filters" onClick={() => { setAssignee(""); setFilters({ search: "", status: "", priority: "" }); }}>Clear filters</button>}
      </div>}
      {layout === "board" ? (
        <div className="task-board">{grouped.map(({ status, tasks: columnTasks }) => <section className="task-column" key={status}>
          <div className="task-column-heading"><span className={`status-dot status-${status.toLowerCase()}`} /><strong>{statusNames[status]}</strong><span>{columnTasks.length}</span></div>
          <div className="task-column-body">{columnTasks.map((task) => <TaskCard key={task.id} task={task} onClick={() => onOpen(task)} onStatus={onStatus} />)}
            {!columnTasks.length && <div className="column-empty">Drop into a better day.<br />No tasks in this lane.</div>}
          </div>
        </section>)}</div>
      ) : <section className="panel task-table-panel">
        <div className="task-table-head"><span>Task</span><span>Priority</span><span>Status</span><span>Due date</span><span>Created</span></div>
        {tasks.map((task) => <TaskRow key={task.id} task={task} onOpen={() => onOpen(task)} />)}
        {!tasks.length && <EmptyState icon={Search} title="No tasks found" text="Try changing your filters or search terms." />}
      </section>}
      <div className="pagination-row"><span>Showing {tasks.length ? (page - 1) * pagination.limit + 1 : 0}–{(page - 1) * pagination.limit + tasks.length} of {pagination.total} tasks · {roleLabel(user.role)} view</span><div><button className="button button-quiet button-small" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={14} />Previous</button><span>Page {page} of {Math.max(pagination.totalPages, 1)}</span><button className="button button-quiet button-small" disabled={page >= pagination.totalPages} onClick={() => setPage(page + 1)}>Next<ChevronRight size={14} /></button></div></div>
    </>
  );
}

function TaskCard({ task, onClick, onStatus }) {
  const [menuOpen, setMenuOpen] = useState(false);
  return <article className="task-card">
    <div className="task-card-top"><span className={`priority-pill priority-pill-${task.priority.toLowerCase()}`}><span />{priorityNames[task.priority]}</span><div className="task-menu-wrap"><button className="icon-btn task-menu-btn" aria-label="Change task status" onClick={() => setMenuOpen(!menuOpen)}><MoreHorizontal size={19} /></button>{menuOpen && <div className="status-menu">{EDITABLE_STATUSES.map((status) => <button key={status} onClick={() => { setMenuOpen(false); onStatus(task, status); }}><span className={`status-dot status-${status.toLowerCase()}`} />{statusNames[status]}{status === task.status && <Check size={14} />}</button>)}</div>}</div></div>
    <button className="task-card-title" onClick={onClick}>{task.title}</button>
    <p className="task-card-description">{task.description || "No description added yet."}</p>
    <div className="task-card-meta"><span className={isOverdue(task) ? "due-overdue" : ""}><CalendarDays size={14} />{task.dueDate ? formatDate(task.dueDate) : "No due date"}</span><button className="comment-count" onClick={onClick}><MessageCircle size={14} />Discussion</button></div>
    <div className="task-card-footer"><span className={`status-label status-label-${task.status.toLowerCase()}`}>{statusNames[task.status]}</span><span className="task-card-id">#{task.id.slice(0, 5).toUpperCase()}</span></div>
  </article>;
}

function TaskRow({ task, onOpen }) {
  return <button className="task-row" onClick={onOpen}>
    <span className="row-title-wrap"><span className={`priority-mark priority-${task.priority.toLowerCase()}`} /><span><strong>{task.title}</strong><small>Updated {formatDate(task.updatedAt || task.createdAt, { month: "short", day: "numeric", year: "numeric" })}</small></span></span>
    <span data-label="Priority"><span className={`priority-text priority-text-${task.priority.toLowerCase()}`}>{priorityNames[task.priority]}</span></span>
    <span data-label="Status"><span className={`status-label status-label-${task.status.toLowerCase()}`}>{statusNames[task.status]}</span></span>
    <span data-label="Due date" className={isOverdue(task) ? "due-overdue" : ""}>{formatDate(task.dueDate)}</span>
    <span data-label="Created" className="row-created">{formatDate(task.createdAt)}</span>
  </button>;
}

function EmptyState({ icon: Icon, title, text, action }) {
  return <div className="empty-state"><div className="empty-icon"><Icon size={20} /></div><strong>{title}</strong><p>{text}</p>{action}</div>;
}

function TaskForm({ task, users, busy, onClose, onSave }) {
  const [values, setValues] = useState({
    title: task?.title || "",
    description: task?.description || "",
    priority: task?.priority || "MEDIUM",
    dueDate: task?.dueDate ? new Date(task.dueDate).toISOString().slice(0, 10) : "",
    estimatedHours: task?.estimatedHours ?? "",
    assignedToId: task?.assignedToId || "",
  });
  const [error, setError] = useState("");

  const setValue = (key, value) => setValues((current) => ({ ...current, [key]: value }));
  async function submit(event) {
    event.preventDefault();
    if (values.title.trim().length < 3) {
      setError("Task titles need at least 3 characters.");
      return;
    }
    setError("");
    const body = {
      title: values.title.trim(),
      description: values.description.trim() || null,
      priority: values.priority,
      dueDate: values.dueDate ? new Date(`${values.dueDate}T23:59:00`).toISOString() : null,
      estimatedHours: values.estimatedHours === "" ? null : Number(values.estimatedHours),
      assignedToId: values.assignedToId || null,
    };
    await onSave(body, task);
  }

  return <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <form className="task-form-modal" onSubmit={submit}>
      <div className="modal-heading"><div><span className="eyebrow">{task ? "TASK DETAILS" : "NEW WORK ITEM"}</span><h2>{task ? "Edit task" : "Create a task"}</h2><p>{task ? "Keep the details up to date." : "Give your team a clear next step."}</p></div><button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><X size={19} /></button></div>
      {error && <div className="form-error">{error}</div>}
      <label className="form-field">Task name<input autoFocus maxLength="200" value={values.title} onChange={(event) => setValue("title", event.target.value)} placeholder="e.g. Launch the new onboarding flow" required /></label>
      <label className="form-field">Description<textarea maxLength="5000" rows="3" value={values.description} onChange={(event) => setValue("description", event.target.value)} placeholder="Add context, links, or acceptance criteria..." /></label>
      <div className="form-grid">
        <label className="form-field">Priority<select value={values.priority} onChange={(event) => setValue("priority", event.target.value)}>{PRIORITIES.map((priority) => <option key={priority} value={priority}>{priorityNames[priority]}</option>)}</select></label>
        <label className="form-field">Due date<input type="date" value={values.dueDate} onChange={(event) => setValue("dueDate", event.target.value)} /></label>
      </div>
      <div className="form-grid">
        <label className="form-field">Estimate (hours)<input type="number" min="0.25" step="0.25" value={values.estimatedHours} onChange={(event) => setValue("estimatedHours", event.target.value)} placeholder="e.g. 4" /></label>
        <label className="form-field">{task ? "Assign / reassign" : "Assign to"}<select value={values.assignedToId} onChange={(event) => setValue("assignedToId", event.target.value)}><option value="" disabled={Boolean(task)}>{task ? "No assignee" : "Unassigned"}</option>{users.filter((member) => member.role === "EMPLOYEE" && (member.isActive || member.id === task?.assignedToId)).map((member) => <option key={member.id} value={member.id} disabled={!member.isActive}>{member.name}{member.isActive ? "" : " (inactive)"}</option>)}</select></label>
      </div>
      <div className="modal-footer"><button type="button" className="button button-quiet" onClick={onClose}>Cancel</button><button className="button button-primary" disabled={busy}>{busy && <LoaderCircle size={16} className="spin" />}{task ? "Save changes" : "Create task"}<ArrowRight size={15} /></button></div>
    </form>
  </div>;
}

function TaskDrawer({ state, user, canManage, onClose, onEdit, onDelete, onStatus, onComment, onChangeComment, runAI, notify }) {
  const [comment, setComment] = useState("");
  const [commentBusy, setCommentBusy] = useState(false);
  const [aiLoading, setAiLoading] = useState("");
  const [aiResults, setAiResults] = useState({});
  const task = state.task;
  const canEdit = user.role === "ADMIN" || (user.role === "MANAGER" && task.createdById === user.id);
  const comments = state.comments || [];
  const activities = task.activities || [];

  async function submitComment(event) {
    event.preventDefault();
    if (!comment.trim()) return;
    setCommentBusy(true);
    try {
      await onComment(task.id, comment.trim());
      setComment("");
    } catch {
      // The parent displays the API error.
    } finally {
      setCommentBusy(false);
    }
  }

  async function askAI(action, label) {
    setAiLoading(action);
    try {
      const result = await runAI(task.id, action);
      setAiResults((current) => ({ ...current, [action]: result }));
    } catch (error) {
      notify(error.message, "error");
    } finally {
      setAiLoading("");
    }
  }

  return <div className="drawer-layer" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <aside className="task-drawer">
      <header className="drawer-top"><div className="drawer-breadcrumb"><ListTodo size={15} />Tasks<ChevronRight size={14} /><span>#{task.id.slice(0, 6).toUpperCase()}</span></div><div className="drawer-actions">{canEdit && <button className="button button-quiet button-small" onClick={() => onEdit(task)}>Edit</button>}{canEdit && <button className="icon-btn danger-icon" aria-label="Delete task" onClick={() => onDelete(task)}><X size={17} /></button>}<button className="icon-btn" aria-label="Close task details" onClick={onClose}><X size={19} /></button></div></header>
      {state.loading ? <div className="drawer-loading"><LoaderCircle className="spin" size={22} />Loading task details...</div> : <>
        <div className="drawer-scroll">
          <div className="drawer-task-heading"><div className="drawer-status-row"><span className={`priority-pill priority-pill-${task.priority.toLowerCase()}`}><span />{priorityNames[task.priority]}</span><span className={`status-label status-label-${task.status.toLowerCase()}`}>{statusNames[task.status]}</span></div><h1>{task.title}</h1><p>{task.description || "No description has been added."}</p>
            <label className="drawer-status-control">Update status<select value={task.status} onChange={(event) => onStatus(task, event.target.value)}>{EDITABLE_STATUSES.map((status) => <option key={status} value={status}>{statusNames[status]}</option>)}</select><ChevronDown size={15} /></label>
          </div>
          <div className="detail-grid">
            <DetailItem icon={CalendarDays} label="Due date" value={task.dueDate ? formatDate(task.dueDate, { month: "long", day: "numeric", year: "numeric" }) : "Not set"} />
            <DetailItem icon={Clock3} label="Estimate" value={task.estimatedHours ? `${task.estimatedHours} hours` : "Not estimated"} />
            <DetailItem icon={AvatarIcon} label="Assignee" value={task.assignedTo?.name || "Unassigned"} />
            <DetailItem icon={BriefcaseBusiness} label="Created by" value={task.createdBy?.name || "Unknown"} />
          </div>
          <section className="drawer-section ai-section">
            <div className="drawer-section-heading"><div><span className="ai-heading-icon"><Sparkles size={15} /></span><h3>Orbit AI</h3></div><span className="powered-label">GEMINI POWERED</span></div>
            <p className="ai-description">Get a second perspective on the work. Recommendations never change your task automatically.</p>
            <div className="ai-actions">
              <button onClick={() => askAI("summarize", "Summary")} disabled={Boolean(aiLoading)}><MessageCircle size={14} />Summarize</button>
              <button onClick={() => askAI("recommend-status", "Status")} disabled={Boolean(aiLoading)}><Activity size={14} />Suggest status</button>
              <button onClick={() => askAI("recommend-priority", "Priority")} disabled={Boolean(aiLoading)}><ArrowUp size={14} />Suggest priority</button>
              <button onClick={() => askAI("estimate-effort", "Effort")} disabled={Boolean(aiLoading)}><Clock3 size={14} />Estimate effort</button>
            </div>
            {aiLoading && <div className="ai-loading"><LoaderCircle size={15} className="spin" />Thinking through the task...</div>}
            {Object.entries(aiResults).map(([action, result]) => <AIResult key={action} action={action} result={result} />)}
          </section>
          <section className="drawer-section">
            <div className="drawer-section-heading"><div><MessageCircle size={17} /><h3>Discussion</h3><span className="section-count">{comments.length}</span></div></div>
            <div className="comment-list">{comments.map((item) => <CommentItem key={item.id} comment={item} currentUser={user} canAdminDelete={user.role === "ADMIN"} onEdit={onChangeComment} onDelete={onChangeComment} />)}
              {!comments.length && <div className="comment-empty">Start the conversation. Share an update, ask a question, or call out a blocker.</div>}
            </div>
            <form className="comment-form" onSubmit={submitComment}><Avatar name={user.name} size="small" /><textarea value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Write an update..." maxLength="5000" rows="2" /><button className="send-comment" aria-label="Send comment" disabled={commentBusy || !comment.trim()}>{commentBusy ? <LoaderCircle size={16} className="spin" /> : <Send size={16} />}</button></form>
          </section>
          <section className="drawer-section activity-section">
            <div className="drawer-section-heading"><div><Activity size={17} /><h3>Activity</h3></div></div>
            {activities.length ? activities.slice(0, 8).map((item) => <div className="activity-item" key={item.id}><span className="activity-mark"><Activity size={13} /></span><span>{item.details || item.action.replaceAll("_", " ").toLowerCase()}<small>{formatDate(item.createdAt, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</small></span></div>) : <div className="comment-empty">Task changes and updates will show up here.</div>}
          </section>
        </div>
      </>}
    </aside>
  </div>;
}

function AvatarIcon({ size = 16 }) {
  return <Users size={size} />;
}

function DetailItem({ icon: Icon, label, value }) {
  return <div className="detail-item"><span className="detail-icon"><Icon size={15} /></span><span><small>{label}</small><strong>{value}</strong></span></div>;
}

function AIResult({ action, result }) {
  const entries = Object.entries(result || {}).filter(([key]) => !["applied", "currentStatus", "currentPriority", "currentEstimatedHours"].includes(key));
  return <div className="ai-result"><div className="ai-result-title"><Sparkles size={14} />{action.replaceAll("-", " ")}</div>{entries.map(([key, value]) => <div className="ai-result-row" key={key}><strong>{key.replace(/([A-Z])/g, " $1").replace(/^./, (letter) => letter.toUpperCase())}</strong>{Array.isArray(value) ? <ul>{value.map((item, index) => <li key={index}>{item}</li>)}</ul> : <span>{String(value)}</span>}</div>)}{result.applied === false && <small className="ai-not-applied">Suggestion only · not applied</small>}</div>;
}

function CommentItem({ comment, currentUser, canAdminDelete, onEdit, onDelete }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(comment.content);
  const mine = comment.authorId === currentUser.id;
  async function save() {
    if (!draft.trim() || draft === comment.content) { setEditing(false); return; }
    await onEdit(comment, draft);
    setEditing(false);
  }
  async function remove() {
    if (window.confirm("Delete this comment?")) await onDelete(comment, "", true);
  }
  return <article className="comment-item"><Avatar name={comment.author?.name} size="small" /><div className="comment-body"><div className="comment-meta"><strong>{comment.author?.name || "Team member"}</strong><span>{formatDate(comment.createdAt, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span>{mine && <span className="you-tag">YOU</span>}</div>{editing ? <><textarea className="edit-comment" value={draft} onChange={(event) => setDraft(event.target.value)} /><div className="comment-edit-actions"><button onClick={() => setEditing(false)}>Cancel</button><button onClick={save}>Save</button></div></> : <p>{comment.content}</p>}{(mine || canAdminDelete) && !editing && <div className="comment-controls">{mine && <button onClick={() => setEditing(true)}>Edit</button>}<button onClick={remove}>Delete</button></div>}</div></article>;
}

function TeamView({ user, users, token, onManage, onRefresh }) {
  const [selected, setSelected] = useState(null);
  const [workload, setWorkload] = useState(null);
  const [loadingWorkload, setLoadingWorkload] = useState(false);
  const activeCount = users.filter((member) => member.isActive).length;
  const employeeCount = users.filter((member) => member.role === "EMPLOYEE").length;

  async function inspect(member) {
    setSelected(member);
    setWorkload(null);
    if (member.role !== "EMPLOYEE") return;
    setLoadingWorkload(true);
    try {
      const result = await request(`/tasks/workload/${member.id}`, { token });
      setWorkload(result.data);
    } catch (error) {
      setWorkload({ error: error.message });
    } finally {
      setLoadingWorkload(false);
    }
  }

  return <>
    <SectionHeading eyebrow="PEOPLE & PERMISSIONS" title="Your team" description="A clear picture of the people and work behind the progress." action={<button className="button button-quiet" onClick={onRefresh}><Activity size={16} />Refresh</button>} />
    <div className="team-metrics"><MetricCard label="Team members" value={users.length} note="Across all roles" icon={Users} tone="violet" /><MetricCard label="Active accounts" value={activeCount} note="Can access the workspace" icon={ShieldCheck} tone="green" /><MetricCard label="Employees" value={employeeCount} note="Available for assignment" icon={BriefcaseBusiness} tone="blue" /></div>
    <div className="team-layout"><section className="panel team-list-panel"><div className="panel-heading"><div><h2>People</h2><p>Click a person to view their workload</p></div><span className="section-count">{users.length}</span></div>
      {users.map((member) => <button className={`team-member ${selected?.id === member.id ? "team-member-selected" : ""}`} key={member.id} onClick={() => inspect(member)}>
        <Avatar name={member.name} /><span className="team-member-copy"><strong>{member.name}</strong><small>{member.email}</small></span><span className={`role-chip role-${member.role.toLowerCase()}`}>{roleLabel(member.role)}</span><span className={`member-state ${member.isActive ? "member-active" : "member-inactive"}`}>{member.isActive ? "Active" : "Inactive"}</span><ChevronRight size={16} />
      </button>)}
      {!users.length && <EmptyState icon={Users} title="No team members yet" text="Registered accounts will appear here." />}
    </section>
    <section className="panel workload-panel"><div className="panel-heading"><div><h2>{selected ? "Workload" : "Team workload"}</h2><p>{selected ? `Assigned tasks for ${selected.name}` : "Choose an employee to see their workload."}</p></div><Activity className="heading-icon" size={18} /></div>
      {!selected ? <EmptyState icon={BriefcaseBusiness} title="Select a teammate" text="Workload is grouped by task status." /> : loadingWorkload ? <div className="workload-loading"><LoaderCircle size={19} className="spin" />Loading workload...</div> : workload?.error ? <div className="form-error">{workload.error}</div> : workload ? <WorkloadDetail workload={workload} /> : <EmptyState icon={Users} title={selected.role !== "EMPLOYEE" ? "No employee workload" : "No workload data"} text={selected.role !== "EMPLOYEE" ? "Workload is available for employee accounts." : "No tasks assigned yet."} />}
    </section></div>
    {isCurrentUser(user, selected) && <p className="team-note">You're viewing your own account. Account changes apply immediately.</p>}
    {user.role === "ADMIN" && <section className="panel admin-panel"><div className="panel-heading"><div><h2>Account administration</h2><p>Roles and account access are managed by administrators.</p></div><ShieldCheck size={18} /></div><div className="admin-table"><div className="admin-table-head"><span>Member</span><span>Role</span><span>Account</span><span>Actions</span></div>{users.map((member) => <div className="admin-row" key={member.id}><span className="admin-member"><strong>{member.name}</strong><small>{member.email}</small></span><label className="admin-role-control"><span>Role</span><select aria-label={`Role for ${member.name}`} title={member.id === user.id ? "You cannot change your own role" : undefined} disabled={member.id === user.id} value={member.role} onChange={(event) => onManage(member, "/role", { role: event.target.value })}><option value="ADMIN">Admin</option><option value="MANAGER">Manager</option><option value="EMPLOYEE">Employee</option></select></label><span className={`member-state admin-account-state ${member.isActive ? "member-active" : "member-inactive"}`}><span className="admin-state-label">Account</span>{member.isActive ? "Active" : "Inactive"}</span><button className="button button-small button-quiet" disabled={member.id === user.id} onClick={() => onManage(member, member.isActive ? "/deactivate" : "/reactivate")}>{member.id === user.id ? "You" : member.isActive ? "Deactivate" : "Reactivate"}</button></div>)}</div></section>}
  </>;
}

function isCurrentUser(user, selected) {
  return selected?.id === user.id;
}

function WorkloadDetail({ workload }) {
  const total = workload.totalTasks || 0;
  return <><div className="workload-person"><Avatar name={workload.employee.name} /><span><strong>{workload.employee.name}</strong><small>{workload.employee.email}</small></span><span className="workload-total"><strong>{total}</strong><small>tasks</small></span></div><div className="workload-bars">{STATUSES.map((status) => {
    const value = workload.workload?.[status] || 0;
    const width = total ? Math.max(value / total * 100, value ? 5 : 0) : 0;
    return <div className="workload-row" key={status}><span>{statusNames[status]}</span><div className="workload-track"><i className={`workload-fill fill-${status.toLowerCase()}`} style={{ width: `${width}%` }} /></div><strong>{value}</strong></div>;
  })}</div></>;
}

function ProfileView({ user, onSave, onSignOut }) {
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await onSave({ name: name.trim(), email: email.trim() });
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  }

  return <>
    <SectionHeading eyebrow="YOUR ACCOUNT" title="My profile" description="Keep your personal details current." />
    <div className="profile-layout"><section className="panel profile-card">
      <div className="profile-cover"><span className="profile-orbit orbit-one" /><span className="profile-orbit orbit-two" /><span className="profile-spark"><Sparkles size={18} /></span></div>
      <div className="profile-avatar-wrap"><Avatar name={user.name} size="large" /><span className="profile-online-dot" /></div>
      <div className="profile-identity"><h2>{user.name}</h2><p>{user.email}</p><span className={`role-chip role-${user.role.toLowerCase()}`}>{roleLabel(user.role)}</span></div>
      <div className="profile-facts"><span><ShieldCheck size={15} />Account active</span><span><CalendarDays size={15} />Member since {formatDate(user.createdAt, { month: "long", year: "numeric" })}</span></div>
    </section>
    <section className="panel profile-edit-panel"><div className="panel-heading"><div><h2>Personal information</h2><p>Changes will update your workspace profile.</p></div><Settings2 size={18} /></div>
      {error && <div className="form-error">{error}</div>}
      <form className="profile-form" onSubmit={submit}><label className="form-field">Full name<input value={name} onChange={(event) => setName(event.target.value)} required minLength="2" /></label><label className="form-field">Email address<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label><label className="form-field">Workspace role<input value={roleLabel(user.role)} disabled /></label><div className="profile-form-actions"><button className="button button-quiet" type="button" onClick={onSignOut}><LogOut size={15} />Sign out</button><button className="button button-primary" disabled={saving}><Check size={16} />{saving ? "Saving..." : "Save changes"}</button></div></form>
    </section></div>
  </>;
}

function AuthScreen({ onSubmit, busy, theme, onToggleTheme }) {
  const [mode, setMode] = useState("landing");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  function submit(event) {
    event.preventDefault();
    onSubmit(mode, mode === "register" ? { name: name.trim(), email: email.trim(), password } : { email: email.trim(), password });
  }

  if (mode === "landing") {
    return <LandingPage
      theme={theme}
      onToggleTheme={onToggleTheme}
      onSignIn={() => setMode("login")}
      onRegister={() => setMode("register")}
    />;
  }

  return <main className="auth-screen">
    <section className="auth-showcase"><div className="auth-brand"><div className="brand-mark">o</div><span>orbit<span className="brand-dot">.</span></span></div>
      <div className="showcase-content"><span className="auth-kicker"><span />YOUR WORK, IN ORBIT</span><h1>Make room for<br /><em>great work.</em></h1><p>One calm place to bring your team's tasks, progress, and ideas together.</p>
        <div className="showcase-preview"><div className="preview-head"><span className="preview-dots"><i /><i /><i /></span><span>Workspace overview</span><span className="preview-status"><span /> LIVE</span></div><div className="preview-content"><div className="preview-mini-label">THIS WEEK <ArrowUpRight size={13} /></div><div className="preview-count">24 <span>tasks in motion</span></div><div className="preview-bars"><i /><i /><i /><i /><i /><i /><i /></div><div className="preview-legend"><span><i className="legend-purple" />In progress</span><span><i className="legend-lime" />Completed</span></div></div></div>
      </div><div className="showcase-footer"><span>Thoughtful work happens together.</span><span>01 — 04</span></div><span className="showcase-grid" />
    </section>
    <section className="auth-form-side"><button className="icon-btn auth-theme-toggle" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`} title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`} onClick={onToggleTheme}>{theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}</button><div className="auth-form-wrap"><div className="auth-mobile-brand"><div className="brand-mark">o</div><span>orbit<span className="brand-dot">.</span></span></div><button className="auth-back" type="button" onClick={() => setMode("landing")}><ArrowLeft size={14} />Back to overview</button><div className="auth-heading"><span className="eyebrow">{mode === "login" ? "WELCOME BACK" : "GET STARTED"}</span><h2>{mode === "login" ? "Sign in to Orbit" : "Create your account"}</h2><p>{mode === "login" ? "Your team’s next great thing is waiting." : "Join your team and start moving work forward."}</p></div>
      <form className="auth-form" onSubmit={submit}>{mode === "register" && <label className="form-field">Full name<input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Your name" minLength="2" required /></label>}<label className="form-field">Work email<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" required /></label><label className="form-field">Password<span className="auth-password-field"><input type={showPassword ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder={mode === "login" ? "Enter your password" : "At least 8 characters"} minLength={mode === "register" ? 8 : 1} required /><button className="password-visibility" type="button" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span></label><button className="button button-primary auth-submit" disabled={busy}>{busy && <LoaderCircle size={16} className="spin" />}{mode === "login" ? "Sign in" : "Create account"}<ArrowRight size={16} /></button></form>
      <div className="auth-switch">{mode === "login" ? "New to your workspace?" : "Already have an account?"}<button onClick={() => setMode(mode === "login" ? "register" : "login")}>{mode === "login" ? "Create an account" : "Sign in"}</button></div><div className="auth-security"><ShieldCheck size={15} />Your account is protected with secure authentication.</div><div className="auth-api-hint">Connecting to <code>{apiUrl}</code></div></div><footer className="auth-side-footer"><span>© {new Date().getFullYear()} Orbit Workspace</span><a href={`${apiUrl.replace(/\/api$/, "")}/api-docs`} target="_blank" rel="noreferrer">API documentation <ArrowUpRight size={12} /></a></footer>
    </section>
  </main>;
}

function LandingPage({ theme, onToggleTheme, onSignIn, onRegister }) {
  return <main className="landing-page">
    <header className="landing-header">
      <a className="landing-brand" href="#" aria-label="Orbit home"><span className="brand-mark">o</span><span>orbit<span className="brand-dot">.</span></span></a>
      <nav className="landing-nav" aria-label="Main navigation"><a href="#features">Why Orbit</a><a href="#how-it-works">How it works</a></nav>
      <div className="landing-header-actions">
        <button className="icon-btn landing-theme-toggle" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`} title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`} onClick={onToggleTheme}>{theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}</button>
        <button className="landing-signin" onClick={onSignIn}>Sign in</button>
        <button className="button button-primary landing-header-cta" onClick={onRegister}>Get started <ArrowRight size={15} /></button>
      </div>
    </header>
    <section className="landing-hero" id="how-it-works">
      <div className="landing-copy">
        <span className="landing-kicker"><span />ONE WORKSPACE. CLEAR MOMENTUM.</span>
        <h1>Bring your team’s work <em>into orbit.</em></h1>
        <p>Keep tasks, people, and progress moving together. Orbit gives your team one calm place to plan the work and make the next step clear.</p>
        <div className="landing-cta-row"><button className="button button-primary" onClick={onRegister}>Create your account <ArrowRight size={16} /></button><button className="landing-text-cta" onClick={onSignIn}>I already have an account <ArrowUpRight size={15} /></button></div>
        <div className="landing-trust"><ShieldCheck size={16} /><span>Role-aware access keeps each workspace focused and secure.</span></div>
      </div>
      <div className="landing-preview-wrap" aria-label="Illustration of the Orbit task dashboard">
        <div className="landing-preview-glow" />
        <div className="landing-preview">
          <div className="landing-preview-top"><div className="preview-dots"><i /><i /><i /></div><span>Workspace / Overview</span><span className="landing-preview-live"><i />YOUR TEAM</span></div>
          <div className="landing-preview-content">
            <div className="landing-preview-title"><span><small>MONDAY, DECEMBER 8</small><strong>A clear view of what’s moving.</strong></span><span className="landing-preview-add"><Plus size={15} /></span></div>
            <div className="landing-preview-stats"><div><small>IN PROGRESS</small><strong>Design system refresh</strong><span><i className="status-dot status-in_progress" />Moving forward</span></div><div><small>NEXT UP</small><strong>Review launch plan</strong><span><i className="status-dot status-in_review" />Team review</span></div></div>
            <div className="landing-preview-task"><span className="preview-task-icon"><CheckCheck size={16} /></span><span><strong>Today’s priorities</strong><small>Tasks stay visible. Progress stays shared.</small></span><ArrowUpRight size={15} /></div>
            <div className="landing-preview-footer"><span><i className="preview-violet" />Plan with clarity</span><span><i className="preview-lime" />Move as a team</span><span><Sparkles size={12} />Think with AI</span></div>
          </div>
        </div>
        <div className="landing-float-card"><span className="landing-float-icon"><Bot size={16} /></span><span><strong>A little extra insight</strong><small>AI suggestions, always yours to decide.</small></span></div>
      </div>
    </section>
    <section className="landing-features" id="features">
      <div className="landing-section-heading"><span className="eyebrow">MADE FOR THE WAY TEAMS WORK</span><h2>Less chasing. More moving.</h2><p>Bring the everyday pieces of team work into one thoughtful flow.</p></div>
      <div className="landing-feature-grid">
        <article className="landing-feature-card"><span className="landing-feature-icon feature-violet"><ListTodo size={20} /></span><h3>Keep work in view</h3><p>Create and assign tasks, set priorities and due dates, then follow progress from one shared board.</p><span className="feature-step">01 <ArrowRight size={13} /></span></article>
        <article className="landing-feature-card"><span className="landing-feature-icon feature-green"><Users size={20} /></span><h3>Move forward together</h3><p>Share updates in task discussions, see team workload, and keep the right people in the loop.</p><span className="feature-step">02 <ArrowRight size={13} /></span></article>
        <article className="landing-feature-card"><span className="landing-feature-icon feature-orange"><Sparkles size={20} /></span><h3>Get a fresh perspective</h3><p>Ask Gemini to summarize a discussion or suggest status, priority, and effort—with you in control.</p><span className="feature-step">03 <ArrowRight size={13} /></span></article>
      </div>
    </section>
    <section className="landing-bottom-cta"><div><span className="eyebrow">YOUR TEAM’S NEXT STEP STARTS HERE</span><h2>Make good work easier to see.</h2><p>Set up your account and bring your team into Orbit.</p></div><button className="button button-dark" onClick={onRegister}>Get started <ArrowRight size={16} /></button></section>
    <footer className="landing-footer"><a className="landing-brand landing-brand-small" href="#"><span className="brand-mark">o</span><span>orbit<span className="brand-dot">.</span></span></a><span>Thoughtful work happens together.</span><a href={`${apiUrl.replace(/\/api$/, "")}/api-docs`} target="_blank" rel="noreferrer">Explore API docs <ArrowUpRight size={13} /></a></footer>
  </main>;
}

export default App;
