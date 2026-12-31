<?php

use App\Http\Controllers\Admin\AdoptionController;
use App\Http\Controllers\Admin\GitHubController;
use App\Http\Controllers\Admin\ModerationController;
use App\Http\Controllers\Admin\OverviewController;
use App\Http\Controllers\Admin\ProjectController as AdminProjectController;
use App\Http\Controllers\Admin\ProjectHealthController;
use App\Http\Controllers\Admin\SubscriptionController;
use App\Http\Controllers\Admin\TaskController as AdminTaskController;
use App\Http\Controllers\Admin\UserController;
use App\Http\Controllers\AccountConnectionController;
use App\Http\Controllers\AccountGitHubController;
use App\Http\Controllers\AccountProfileController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\ContentReportController;
use App\Http\Controllers\ProjectController;
use App\Http\Controllers\ProjectInvitationController;
use App\Http\Controllers\TaskController;
use App\Http\Controllers\TaskSuggestionController;
use App\Http\Controllers\WorkspaceController;
use App\Http\Controllers\SkillsProfileController;
use App\Http\Middleware\EnsureActiveAccount;
use App\Http\Middleware\EnsureAdmin;
use Illuminate\Support\Facades\Route;

Route::post('/register', [AuthController::class, 'register']);
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:10,1,teamflow-login');

Route::middleware('auth:sanctum')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);
});

Route::middleware(['auth:sanctum', EnsureActiveAccount::class])->group(function () {
    Route::get('/user', [AuthController::class, 'user']);
    Route::patch('/user/profile', [AccountProfileController::class, 'update']);
    Route::get('/user/connections', [AccountConnectionController::class, 'index']);
    Route::post('/user/connections', [AccountConnectionController::class, 'store'])
        ->middleware('throttle:20,1,account-connections');
    Route::delete('/user/connections/{connection}', [AccountConnectionController::class, 'destroy'])->whereNumber('connection');
    Route::patch('/user/github-issues', [AccountGitHubController::class, 'update'])
        ->middleware('throttle:10,1,account-github-issues');
    Route::get('/user/github-tokens', [AccountGitHubController::class, 'index']);
    Route::post('/user/github-tokens', [AccountGitHubController::class, 'store'])
        ->middleware('throttle:10,1,account-github-tokens');
    Route::delete('/user/github-tokens/{token}', [AccountGitHubController::class, 'destroy'])->whereNumber('token');
    Route::get('/users/{user}/skills-profile', [SkillsProfileController::class, 'show'])->whereNumber('user');
    Route::put('/user/skills-profile', [SkillsProfileController::class, 'update']);
    Route::get('/workspace', WorkspaceController::class);
    Route::get('/board', [TaskController::class, 'board']);
    Route::get('/projects', [ProjectController::class, 'index']);
    Route::post('/projects', [ProjectController::class, 'store']);
    Route::get('/projects/{project}', [ProjectController::class, 'show']);
    Route::get('/projects/{project}/github', [ProjectController::class, 'github'])->middleware('throttle:12,1,github');
    Route::get('/project-invitations', [ProjectInvitationController::class, 'index']);
    Route::post('/projects/{project}/invitations', [ProjectInvitationController::class, 'store'])
        ->middleware('throttle:20,1,project-invite');
    Route::patch('/project-invitations/{invitation}', [ProjectInvitationController::class, 'update']);
    Route::post('/projects/{project}/task-suggestions', [TaskSuggestionController::class, 'store'])
        ->middleware('throttle:4,1,task-suggestion');
    Route::patch('/projects/{project}/task-suggestions/{taskSuggestion}', [TaskSuggestionController::class, 'update'])
        ->scopeBindings();
    Route::get('/projects/{project}/tasks', [TaskController::class, 'index']);
    Route::post('/projects/{project}/tasks', [TaskController::class, 'store']);
    Route::delete('/projects/{project}/tasks/{task}', [TaskController::class, 'destroy'])->scopeBindings();
    Route::patch('/projects/{project}/tasks/{task}/details', [TaskController::class, 'updateDetails'])->scopeBindings();
    Route::patch('/projects/{project}/tasks/{task}', [TaskController::class, 'update'])->scopeBindings();
    Route::post('/projects/{project}/tasks/{task}/github-issue', [TaskController::class, 'syncGitHubIssue'])
        ->scopeBindings()->middleware('throttle:12,1,task-github-issue');
    Route::post('/content-reports', [ContentReportController::class, 'store'])->middleware('throttle:8,1,content-reports');
    Route::get('/moderation/warnings', [ContentReportController::class, 'warnings']);
});

Route::prefix('admin')->group(function () {
    Route::post('/login', [AuthController::class, 'adminLogin'])->middleware('throttle:10,1,teamflow-login');

    Route::middleware(['auth:sanctum', EnsureActiveAccount::class, EnsureAdmin::class])->group(function () {
        Route::get('/user', [AuthController::class, 'user']);
        Route::post('/logout', [AuthController::class, 'logout']);
        Route::get('/overview', OverviewController::class);
        Route::get('/adoption', AdoptionController::class);
        Route::get('/users', [UserController::class, 'index']);
        Route::get('/users/{user}', [UserController::class, 'show']);
        Route::patch('/users/{user}', [UserController::class, 'update']);
        Route::post('/users/{user}/premium', [SubscriptionController::class, 'store']);
        Route::patch('/users/{user}/premium/cancel', [SubscriptionController::class, 'cancel']);
        Route::get('/subscriptions', [SubscriptionController::class, 'index']);
        Route::get('/moderation', [ModerationController::class, 'index']);
        Route::get('/moderation/{report}', [ModerationController::class, 'show']);
        Route::patch('/moderation/{report}', [ModerationController::class, 'update']);
        Route::apiResource('projects', AdminProjectController::class);
        Route::put('/projects/{project}/members/{user}', [AdminProjectController::class, 'addMember']);
        Route::get('/projects/{project}/github', GitHubController::class)->middleware('throttle:12,1,github');
        Route::apiResource('tasks', AdminTaskController::class);
        Route::get('/reports', [ProjectHealthController::class, 'index']);
        Route::get('/reports/projects/{project}', [ProjectHealthController::class, 'show']);
        Route::post('/reports/projects/{project}/explanation', [ProjectHealthController::class, 'explain'])
            ->middleware('throttle:6,1,ollama');
    });
});
