<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Validator;

class CreateFirstAdmin extends Command
{
    protected $signature = 'teamflow:admin';

    protected $description = 'Create the first TeamFlow administrator in a local installation';

    public function handle(): int
    {
        if (! app()->environment('local', 'testing') || ! $this->input->isInteractive()) {
            $this->error('Run this command interactively in a local installation.');

            return self::FAILURE;
        }

        if (User::where('role', 'admin')->exists()) {
            $this->warn('An administrator already exists.');

            return self::FAILURE;
        }

        $validator = Validator::make([
            'name' => trim((string) $this->ask('Name')),
            'username' => trim((string) $this->ask('Username')),
            'email' => strtolower(trim((string) $this->ask('Email'))),
            'password' => $this->secret('Password', false),
            'password_confirmation' => $this->secret('Confirm password', false),
        ], [
            'name' => ['required', 'string', 'max:100'],
            'username' => ['required', 'string', 'max:40', 'unique:users,username'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'min:12', 'max:72', 'confirmed'],
        ]);

        if ($validator->fails()) {
            foreach ($validator->errors()->all() as $message) {
                $this->error($message);
            }

            return self::FAILURE;
        }

        $attributes = $validator->validated();

        if (strlen($attributes['password']) > 72) {
            $this->error('The password must fit within 72 bytes.');

            return self::FAILURE;
        }

        try {
            $created = Cache::lock('teamflow:first-admin', 10)->get(function () use ($attributes) {
                if (User::where('role', 'admin')->exists()) {
                    return false;
                }

                User::create([...$attributes, 'role' => 'admin', 'status' => 'active']);

                return true;
            });
        } catch (UniqueConstraintViolationException) {
            $this->error('The username or email is already in use.');

            return self::FAILURE;
        }

        if (! $created) {
            $this->warn('An administrator already exists or setup is running in another terminal.');

            return self::FAILURE;
        }

        $this->info('Administrator created.');

        return self::SUCCESS;
    }
}
