import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { TasksService } from './tasks.service';

describe('TasksService', () => {
  const owner='11111111-1111-4111-8111-111111111111',approval='22222222-2222-4222-8222-222222222222';
  const query = jest.fn();
  let service: TasksService;
  beforeEach(() => {
    query.mockReset();
    service = new TasksService({ query,transaction:async(work:any)=>work({query}) } as unknown as DatabaseService);
  });

  it('lists with validated filters and urgency-first ordering', async () => {
    query.mockResolvedValue({ rows: [], rowCount: 0 });
    await service.list('golddyousefi', 'open',owner);
    expect(query.mock.calls[0][0]).toContain('priority_score DESC');
    expect(query.mock.calls[0][1]).toEqual(['golddyousefi', 'open',owner]);
  });
  it('rejects unsupported project filters before querying', async () => {
    await expect(service.list('other-project',undefined,owner)).rejects.toBeInstanceOf(BadRequestException);
    expect(query).not.toHaveBeenCalled();
  });
  it('creates tasks with parameterized values', async () => {
    const row = { id: 'task-id', title: 'Prepare content', status: 'open' };
    query.mockResolvedValue({rows:[],rowCount:1}).mockResolvedValueOnce({rows:[{id:approval}],rowCount:1}).mockResolvedValueOnce({rows:[],rowCount:1}).mockResolvedValueOnce({rows:[row],rowCount:1});
    await expect(service.create({
      title: ' Prepare content ', description: '', project_key: 'golddyousefi',
      importance: 5, urgency: 4, due_at: null,
    },owner,approval)).resolves.toEqual({...row,version:1});
    expect(query.mock.calls[2][1]).toEqual(['Prepare content', '', 'golddyousefi', 5, 4, null]);
  });
  it('rejects transitions from terminal states', async () => {
    query.mockResolvedValue({rows:[],rowCount:1}).mockResolvedValueOnce({ rows: [{ status: 'completed',version:1 }], rowCount: 1 });
    await expect(service.transition(approval, 'open',owner,approval)).rejects.toBeInstanceOf(BadRequestException);
  });
  it('returns not found for missing task transitions', async () => {
    query.mockResolvedValue({ rows: [], rowCount: 0 });
    await expect(service.transition(approval, 'completed',owner,approval)).rejects.toBeInstanceOf(NotFoundException);
  });
});
