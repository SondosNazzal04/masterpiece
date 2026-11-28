<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class UserController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:255'],
            'role' => ['nullable', Rule::in(['user', 'admin'])],
            'status' => ['nullable', Rule::in(['active', 'suspended'])],
        ]);

        $users = User::query()
            ->when($filters['search'] ?? null, fn ($query, $search) => $query->where(fn ($names) => $names
                ->whereLike('name', "%{$search}%")
                ->orWhereLike('username', "%{$search}%")
                ->orWhereLike('email', "%{$search}%")))
            ->when($filters['role'] ?? null, fn ($query, $role) => $query->where('role', $role))
            ->when($filters['status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            ->orderBy('name')->orderBy('id')
            ->paginate(20, ['id', 'name', 'username', 'email', 'role', 'status', 'created_at']);

        return response()->json($users);
    }

    public function show(User $user): JsonResponse
    {
        return response()->json(['user' => $user->load([
            'createdProjects:id,name,status,created_by',
            'projects:id,name,status',
        ])]);
    }

    public function update(Request $request, User $user): JsonResponse
    {
        $attributes = $request->validate(['status' => ['required', Rule::in(['active', 'suspended'])]]);

        if ($user->role !== 'user') {
            throw ValidationException::withMessages(['status' => 'Only regular user accounts can be changed here.']);
        }

        $user->update($attributes);

        return $this->show($user);
    }
}
