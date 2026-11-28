<?php

use App\Http\Controllers\Admin\AdminAuthController;
use App\Http\Controllers\Admin\GitHubController;
use App\Http\Controllers\Admin\OverviewController;
use App\Http\Controllers\Admin\ProjectController as AdminProjectController;
use App\Http\Controllers\Admin\ProjectHealthController;
use App\Http\Controllers\Admin\TaskController as AdminTaskController;
use App\Http\Controllers\Admin\UserController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\ProjectController;
use App\Http\Middleware\EnsureActiveAccount;
use App\Http\Middleware\EnsureAdmin;
use Illuminate\Support\Facades\Route;

Route::post('/register', [AuthController::class, 'register']);
Route::post('/login', [AuthController::class, 'login']);

Route::middleware('auth:sanctum')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);
});

Route::middleware(['auth:sanctum', EnsureActiveAccount::class])->group(function () {
    Route::get('/user', [AuthController::class, 'user']);
    Route::get('/projects', [ProjectController::class, 'index']);
    Route::post('/projects', [ProjectController::class, 'store']);
});

Route::prefix('admin')->group(function () {
    Route::post('/login', [AdminAuthController::class, 'login'])->middleware('throttle:10,1');

    Route::middleware(['auth:sanctum', EnsureActiveAccount::class, EnsureAdmin::class])->group(function () {
        Route::get('/user', [AuthController::class, 'user']);
        Route::post('/logout', [AuthController::class, 'logout']);
        Route::get('/overview', OverviewController::class);
        Route::get('/users', [UserController::class, 'index']);
        Route::get('/users/{user}', [UserController::class, 'show']);
        Route::patch('/users/{user}', [UserController::class, 'update']);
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
