# Orbit task workspace

A standalone React + Vite frontend for the Task Tracking API. The workspace includes a responsive task dashboard, task collaboration, role-aware team management, and Gemini-powered task assistance.

## Run locally

1. Start the API from the repository root:

   ```sh
   npm install
   npm run dev
   ```

2. In this folder, install and start the frontend:

   ```sh
   cd frontend
   npm install
   copy .env.example .env
   npm run dev
   ```

3. Open `http://localhost:5173`.

Set `VITE_API_URL` in `frontend/.env` to the backend API URL, including `/api` (default: `http://localhost:5000/api`). The API enables CORS for local development. Use the existing API `/api-docs` page for interactive endpoint documentation.

## Features

- Sign in and employee registration with JWT-backed sessions.
- Public, responsive landing page introducing task management, team collaboration, and AI features before registration or sign-in.
- Show/hide control for password fields.
- Overview metrics, task lanes, recent updates, due-date reminders, search, filters, and board/list layouts.
- Persistent light/dark theme selection and slightly enlarged interface text.
- Create, edit, assign, and delete tasks (Admin and Manager); update task status; inspect activity, comments, estimates, and ownership.
- Role-aware team directory and employee workload by task status; Admins can update roles and activate/deactivate accounts.
- Add, edit, and delete task comments according to API ownership rules.
- Request a task discussion summary, status or priority recommendation, or effort estimate from Gemini. AI suggestions are presented as suggestions and are never applied automatically.
- Update personal name and email, sign out, and open the API health/docs pages.
- Responsive layouts for desktop, tablet, and mobile, with task lanes and details reflowed vertically on narrow screens.

The API remains the source of truth for access permissions. Public registration creates an Employee account; an Admin can later change a user's role.
