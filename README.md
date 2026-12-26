# TeamFlow

TeamFlow helps student teams manage project work. The evaluation dashboard is a React app backed by Laravel 12, Sanctum, and MySQL or MariaDB.

## Run the student task board locally

Configure Laravel as described below. With a local database and `APP_ENV=local`, run:

```powershell
cd backend
php artisan migrate
php artisan teamflow:student-demo
php artisan serve --host=127.0.0.1
```

Run the demo command once per database and save the generated password. Both demo accounts use that password. The command creates one shared project and preserves existing accounts on subsequent runs.

In a second terminal from the repository root:

```powershell
cd frontend/student/react
npm.cmd ci
npm.cmd run dev
```

Open the Vite address printed in the terminal. The app proxies `/api` to Laravel at `http://127.0.0.1:8000`. Set `TEAMFLOW_API_TARGET` in the Vite process if Laravel is running elsewhere.

1. Sign in as `lead@teamflow-board.test`, open **[Demo] Student Task Board**, and create a task assigned to **Demo Teammate**.
2. Sign out and sign in as `member@teamflow-board.test`. Change the task to **In Progress**, then **Done**.
3. Refresh the board to verify the task remains done. Sign back in as the lead to see the same status.

Laravel restricts the board to project members, task creation to the project lead, and status changes to the assigned member. The board also shows the existing **In Review** status.

### Demo project creation and AI task suggestions

1. Sign in as the lead and open **Projects**. Create a project with a concrete description and an optional GitHub repository URL.
2. Invite the demo teammate by email or username (`teamflow-board-member`). Sign in as the teammate and select **Accept** under **Invitations**.
3. Sign back in as the lead, select the new project, and choose **Open Board**. Below **Create task**, select **Suggest tasks**. This uses the same local Ollama configuration described below. Ollama must be running with the configured model installed.
4. Choose an assignee for a draft, then select **Approve and add to Board**. Select **Decline suggestion** on a draft you want to skip.
5. Confirm the approved task appears in **To Do**, then create another task manually.

Invitations are delivered inside TeamFlow to existing accounts. The GitHub URL is saved with the project. AI drafts use the description and recent task titles, and only an approved draft becomes a Board task.

### Create GitHub issues from Board tasks

1. On GitHub, enable Issues for your repository and create a fine-grained personal access token scoped to that repository with **Issues → Read and write** permission. [GitHub issue permissions](https://docs.github.com/en/rest/issues/issues#create-an-issue)
2. Sign in as the project lead. Open **Projects**, select the project, and enter the repository URL and token under **GitHub Issues**. Select **Save GitHub connection**. Laravel stores the token encrypted for that project.
3. Open **Board**. Create a task or approve an AI draft. The task card displays the issue link once GitHub confirms creation.

GitHub receives the task title and description. If syncing fails, TeamFlow keeps the task and shows a retry action to the lead. When GitHub may have received the original request, retry looks for that issue before linking it. The Board's existing tasks are kept as they are.

## Run the admin dashboard locally

Use `backend/.env` to configure a local MySQL or MariaDB database. For a new checkout, install Composer dependencies, copy `.env.example` to `.env`, and run `php artisan key:generate` before the commands below. Keep the existing `.env` and app key on an existing installation.

In the backend terminal:

```powershell
cd backend
php artisan migrate
php artisan teamflow:admin
php artisan teamflow:demo   # Optional, adds labeled sample records
php artisan serve --host=127.0.0.1
```

`teamflow:admin` prompts for a new account and a password of at least 12 characters. Use a username and email that do not belong to any existing account. The command stops if an administrator already exists. Both setup commands are local-only.

In a second terminal from the repository root:

```powershell
cd frontend/admin
npm.cmd ci                  # First run, or after dependency changes
npm.cmd run dev
```

Open the Vite address shown in the terminal and sign in with the new administrator account. Vite proxies `/api` to `http://127.0.0.1:8000` by default. Set `TEAMFLOW_API_TARGET` in the Vite process if Laravel runs at another address.

## Evaluation walkthrough

1. Open **Overview** to see seven days of registrations and project creation, recent records, and platform operations. Select a signal to open its corresponding queue or filter.
2. In **Users**, search accounts and inspect project involvement, recorded task usage, configured GitHub links, plan access, and recent associated reports. Regular accounts can be suspended and reactivated.
3. In **Projects**, create or open a project, review its leader and progress, and add an existing user as a member.
4. In **Tasks**, create an assignment for a project member, filter the task list, then mark the task done. Open the project to see the updated progress.
5. In **Project health**, select a project to review calculated risks and unfinished workload.
6. For GitHub activity, add a public GitHub repository URL in project settings and load recent commits. Filename flags indicate potential sensitivity.
7. For a generated health explanation, run Ollama locally with `qwen3.5:4b` installed and select **Explain with Ollama** in the report. The first generation can take longer while the model loads. Set `OLLAMA_URL` or `OLLAMA_MODEL` in the backend environment to override the defaults. Rules-based findings remain available when Ollama is unavailable.
8. Open **Product insights** for aggregate GitHub adoption, recorded project activity, and Free-account cohorts.
9. Open **Subscriptions** for Free and Premium access counts and grant history. Admins can grant or end Premium from a regular user's detail page. Grants are manual and payment processing is pending.
10. Open **Moderation** to review submitted reports. Reviewers record a reason before dismissing a case, redacting project/task text, issuing a warning, or suspending an eligible account.

## Reporting API

Active signed-in users can use `POST /api/content-reports` with `target_type`, `target_id`, `field`, and `reason`. Supported fields are project `name` or `description`, task `title` or `description`, and teammate profile `name` or `username`. Laravel checks that the reporter participates in the relevant project. `GET /api/moderation/warnings` returns warnings for the signed-in account. The existing student frontend does not call these endpoints yet.

## Verify

Run `php artisan test` from `backend`. The Laravel feature tests use in-memory SQLite. Run `npm.cmd run lint` and `npm.cmd run build` from `frontend/admin`.
