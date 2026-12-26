<?php

namespace App\Console\Commands;

use App\Models\Project;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class LoadStudentDemo extends Command
{
    protected $signature = 'teamflow:student-demo';

    protected $description = 'Create two sign-in accounts and a shared project for the local student board demo';

    public function handle(): int
    {
        if (! app()->environment('local', 'testing')) {
            $this->error('The student demo is only available on local and test installations.');

            return self::FAILURE;
        }

        $people = [
            ['name' => 'Demo Lead', 'username' => 'teamflow-board-lead', 'email' => 'lead@teamflow-board.test'],
            ['name' => 'Demo Teammate', 'username' => 'teamflow-board-member', 'email' => 'member@teamflow-board.test'],
        ];
        $password = Str::random(24);

        try {
            DB::transaction(function () use ($people, $password) {
                [$lead, $member] = array_map(fn ($person) => User::create([
                    ...$person, 'password' => $password, 'role' => 'user', 'status' => 'active',
                ]), $people);
                $project = Project::create([
                    'name' => '[Demo] Student Task Board',
                    'created_by' => $lead->id,
                ]);
                $project->members()->attach([$lead->id, $member->id]);
            });
        } catch (UniqueConstraintViolationException) {
            $this->error('A demo account identifier is already in use. Existing accounts were preserved.');

            return self::FAILURE;
        }

        $this->info('Save these local demo credentials. The password is displayed once.');
        $this->line('Lead: '.$people[0]['email']);
        $this->line('Teammate: '.$people[1]['email']);
        $this->line('Password for both accounts: '.$password);

        return self::SUCCESS;
    }
}
