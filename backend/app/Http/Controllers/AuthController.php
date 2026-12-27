<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Timebox;

class AuthController extends Controller
{
    public function register(Request $request)
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'username' => ['required', 'string', 'max:40', 'unique:users,username'],
            'email' => ['required', 'email', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        $user = User::create([...$validated, 'role' => 'user']);

        $token = $user->createToken('auth_token')->plainTextToken;

        return response()->json([
            'message' => 'Account created successfully.',
            'user' => $user,
            'token' => $token,
        ], 201);
    }

    public function login(Request $request, Timebox $timebox): JsonResponse
    {
        return $this->authenticate($request, $timebox);
    }

    public function adminLogin(Request $request, Timebox $timebox): JsonResponse
    {
        return $this->authenticate($request, $timebox, adminOnly: true);
    }

    private function authenticate(Request $request, Timebox $timebox, bool $adminOnly = false): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email', 'max:255'],
            'password' => ['required', 'string', 'max:255'],
        ]);

        return $timebox->call(function (Timebox $timebox) use ($credentials, $adminOnly) {
            $user = User::where('email', $credentials['email'])->first();
            if (! $user || ! Hash::check($credentials['password'], $user->password)) {
                return response()->json(['message' => 'Invalid email or password.'], 401);
            }

            $isAdmin = $user->role === 'admin';
            if ($adminOnly && (! $isAdmin || $user->status !== 'active')) {
                return response()->json(['message' => 'An active administrator account is required.'], 403);
            }
            if ($user->status !== 'active') {
                return response()->json(['message' => 'Your account is not active.'], 403);
            }

            $timebox->returnEarly();
            $token = $isAdmin
                ? $user->createToken('teamflow-admin', ['*'], now()->addHours(8))
                : $user->createToken('auth_token');

            return response()->json([
                'message' => 'Login successful.',
                'user' => $user,
                'token' => $token->plainTextToken,
            ]);
        }, 400000);
    }

    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()->delete();

        return response()->json([
            'message' => 'Logged out successfully.',
        ]);
    }

    public function user(Request $request)
    {
        $user = $request->user();

        return response()->json([
            'user' => $user,
            'github' => $user->githubIssueSetup(),
        ]);
    }
}
