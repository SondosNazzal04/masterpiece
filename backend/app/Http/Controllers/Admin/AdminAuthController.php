<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Timebox;

class AdminAuthController extends Controller
{
    public function login(Request $request, Timebox $timebox): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email', 'max:255'],
            'password' => ['required', 'string', 'max:255'],
        ]);

        return $timebox->call(function (Timebox $timebox) use ($credentials) {
            $user = User::where('email', $credentials['email'])->first();

            if (! $user || ! Hash::check($credentials['password'], $user->password)) {
                return response()->json(['message' => 'Invalid email or password.'], 401);
            }

            if ($user->role !== 'admin' || $user->status !== 'active') {
                return response()->json(['message' => 'An active administrator account is required.'], 403);
            }

            $timebox->returnEarly();

            return response()->json([
                'user' => $user,
                'token' => $user->createToken('teamflow-admin', ['*'], now()->addHours(8))->plainTextToken,
            ]);
        }, 400000);
    }
}
