import {taskOwner} from '../tasks/tasks.service';
import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

export const FEEDBACK_RATINGS = ['useful', 'not_useful', 'needs_adjustment'] as const;
export type FeedbackRating = (typeof FEEDBACK_RATINGS)[number];
export type FeedbackRecord = { id: string; task_id: string; rating: FeedbackRating; note: string; created_at: Date };
export type CreateFeedbackInput = { task_id: string; rating: FeedbackRating; note: string };

@Injectable()
export class FeedbackService {
  constructor(private readonly database: DatabaseService) {}

  async list(taskId?: string, limit = 50,owner?:string): Promise<FeedbackRecord[]> {
    taskOwner(owner);
    const result = await this.database.query<FeedbackRecord>(
      `SELECT id, task_feedback.task_id, rating, note, created_at FROM task_feedback JOIN task_ownership o ON o.task_id=task_feedback.task_id
       WHERE o.owner_id=$3 AND ($1::uuid IS NULL OR task_feedback.task_id = $1)
       ORDER BY created_at DESC, id DESC LIMIT $2`,
      [taskId ?? null, limit,owner],
    );
    return result.rows;
  }

  async create(input: CreateFeedbackInput,owner?:string): Promise<FeedbackRecord> {
    taskOwner(owner);
    const result = await this.database.query<FeedbackRecord>(
      `INSERT INTO task_feedback (task_id, rating, note)
       SELECT tasks.id, $2, $3 FROM tasks JOIN task_ownership o ON o.task_id=tasks.id WHERE tasks.id = $1 AND o.owner_id=$4
       RETURNING id, task_id, rating, note, created_at`,
      [input.task_id, input.rating, input.note.trim(),owner],
    );
    if (!result.rows[0]) throw new NotFoundException('Task not found.');
    return result.rows[0];
  }
}
