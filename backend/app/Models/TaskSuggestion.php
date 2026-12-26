<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class TaskSuggestion extends Model
{
    protected $fillable = ['title', 'description', 'status', 'task_id'];
}
