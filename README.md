# TeamFlow

TeamFlow helps student teams manage project work. The evaluation dashboard is a React app backed by Laravel 12, Sanctum, and MySQL or MariaDB.

## Run the student task board locally

Configure Laravel as described below. With a local database and `APP_ENV=local`, run:

```powershell
cd backend
php artisan migrate
php artisan db:seed
php artisan serve --host=127.0.0.1

# Or, on Windows/XAMPP, run only this instead of artisan serve:
# .\serve-local.ps1
```

The local seeder prompts for a shared password for eight student accounts. It adds four projects with members, 24 tasks, and task checklists. Rerunning it preserves edits to the seeded records and leaves existing accounts and projects intact.

In a second terminal from the repository root:

```powershell
cd frontend/student/react
npm.cmd ci
npm.cmd run dev
```

Open [TeamFlow](http://localhost:5173/) and sign in to see **Overview**, which shows progress and workload for the selected project. The app proxies `/api` to Laravel at `http://127.0.0.1:8000`. Set `TEAMFLOW_API_TARGET` in the Vite process if Laravel is running elsewhere.

1. Sign in as `aisha.mansour@teamflow.test`, select **Campus Room Booking**, and use **Open Board**. Expand **Create task** and assign a task to **Omar Saleh**.
2. Sign out and sign in as `omar.saleh@teamflow.test`. Change the task to **In Progress**, then **Done**.
3. Refresh the board to verify the task remains done. Sign back in as the lead to see the same status.

Laravel restricts the board to project members, task creation to the project lead, and status changes to the assigned member. The board also shows the existing **In Review** status.

From the student sidebar, open **Project health**, select a project, and click **Check recent commits**. Project members can review vague subjects and Conventional Commits format from the project's public GitHub repository. This review uses the repository URL and works without a GitHub Issues token.

### Project creation and AI task suggestions

1. Sign in as the lead and open **Projects**. Create a project with a concrete description and an optional GitHub repository URL.
2. Invite a teammate by email or username (`omar-saleh`). Sign in as the teammate and select **Accept** under **Invitations**.
3. Sign back in as the lead, select the new project, and choose **Open Board**. Expand **AI task suggestions** and select **Suggest tasks**. This uses the same local Ollama configuration described below. Ollama must be running with the configured model installed.
4. Choose an assignee for a draft, then select **Approve and add to Board**. Select **Decline suggestion** on a draft you want to skip.
5. Confirm the approved task appears in **To Do**, then create another task manually.

Invitations are delivered inside TeamFlow to existing accounts. The GitHub URL is saved with the project. AI drafts use the description and recent task titles, and only an approved draft becomes a Board task.

### Create GitHub issues from Board tasks

1. Enable Issues for your repository. Create a fine-grained personal access token for that repository with **Issues → Read and write**. [GitHub token tutorial](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens#creating-a-fine-grained-personal-access-token)
2. In TeamFlow, sign in with the account that will lead the project. Open **Settings → GitHub Issues** and add a named token. Choose a repository from a project you lead, or enter a GitHub owner for a token covering multiple repositories under that owner. A repository-specific token takes precedence. TeamFlow stores tokens encrypted for your account and lets you remove them individually.
3. Add the repository URL when creating the project, or open the Board of an existing project with a saved URL. Create a task or approve an AI draft. The task card displays the issue link once GitHub confirms creation.
4. You can skip GitHub setup and create tasks as usual. The first task that needs GitHub setup shows a link to **Settings**. After saving a token, return to the Board and select **Retry GitHub issue** on the task.

Seeded projects start without repository URLs. To connect one, open the project in **Admin → Projects**, select **Edit**, and save your real GitHub repository URL. Then sign in as the project lead to add the token in **Settings → GitHub Issues**.

GitHub receives the task title and description. If syncing fails, TeamFlow keeps the task and shows a retry action to the lead. When GitHub may have received the original request, retry looks for that issue before linking it. An existing server or project token can still be used as a fallback.

**Settings** also lets you update your display name and username, and privately save teammates by email or username. Saved teammates appear as suggestions in the project invitation field.

## Run the admin dashboard locally

Use `backend/.env` to configure a local MySQL or MariaDB database. For a new checkout, install Composer dependencies, copy `.env.example` to `.env`, and run `php artisan key:generate` before the commands below. Keep the existing `.env` and app key on an existing installation.

In the backend terminal:

```powershell
cd backend
php artisan migrate
php artisan teamflow:admin
php artisan db:seed         # Optional, loads the local starter workspace
php artisan serve --host=127.0.0.1
```

`teamflow:admin` prompts for a new account and a password of at least 12 characters. Use a username and email that do not belong to any existing account. The command stops if an administrator already exists. Both setup commands are local-only.

With the student frontend running, start the admin frontend in another terminal from the repository root:

```powershell
cd frontend/admin
npm.cmd ci                  # First run, or after dependency changes
npm.cmd run dev
```

Open [TeamFlow sign-in](http://localhost:5173/login) with either account type. TeamFlow opens the admin dashboard or student workspace based on the account's role. [TeamFlow Admin](http://localhost:5173/admin/) opens the same sign-in page when you have no administrator session. Public signup creates student accounts only.

The student Vite server forwards `/admin/` to the admin Vite server on local port `5174`. The browser uses port `5173` for both screens and calls Laravel through `/api`. Laravel checks the administrator role on every protected admin API request. For a deployment, the same URL layout can serve the two production builds behind a single HTTPS origin.

For Vite preview, start both preview servers and open [TeamFlow Admin preview](http://localhost:4173/admin/). The default admin preview port is `4174`. Set `TEAMFLOW_ADMIN_TARGET` on the student Vite server when the admin frontend runs at a different address.

## Evaluation walkthrough

1. Open **Overview** to see seven days of registrations and project creation, recent records, and platform operations. Select a signal to open its corresponding queue or filter.
2. In **Users**, search accounts and inspect project involvement, recorded task usage, and configured GitHub links. Regular accounts can be suspended and reactivated.
3. In **Projects**, create or open a project, review its leader and progress, and add an existing user as a member.
4. In **Tasks**, create an assignment for a project member, filter the task list, then mark the task done. Open the project to see the updated progress.
5. In **Project health**, select a project to review calculated risks and unfinished workload. If it has a public GitHub repository, use **Check recent commits** to review up to 10 subjects for vague wording and Conventional Commits format.

The admin presentation options live in `frontend/admin/src/admin-features.js`. Enable an option there when its workflow is ready to show.

## Reporting API

Active signed-in users can use `POST /api/content-reports` with `target_type`, `target_id`, `field`, and `reason`. Supported fields are project `name` or `description`, task `title` or `description`, and teammate profile `name` or `username`. Laravel checks that the reporter participates in the relevant project. `GET /api/moderation/warnings` returns warnings for the signed-in account. The existing student frontend does not call these endpoints yet.

## Verify

Run `php artisan test` from `backend`. The Laravel feature tests use in-memory SQLite. Run `npm.cmd run lint` and `npm.cmd run build` from `frontend/admin`.
