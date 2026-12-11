// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ saveTask: vi.fn(), saveLead: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/app/(telegram)/tg/admin/tasks/actions', () => ({ updateTelegramTaskAction: mocks.saveTask }));
vi.mock('@/app/(telegram)/tg/admin/inbox/[id]/actions', () => ({ updateTelegramLeadAction: mocks.saveLead }));
import { TaskControls } from '@/app/(telegram)/tg/admin/tasks/task-client';
import { LeadWorkflow } from '@/app/(telegram)/tg/admin/inbox/[id]/workflow-client';
describe('Workflow drafts survive rejected saves', () => {
  beforeEach(() => { mocks.saveTask.mockResolvedValue({ ok: false, error: 'Попробуйте снова' }); mocks.saveLead.mockResolvedValue({ ok: false, error: 'Попробуйте снова' }); });
  afterEach(cleanup);
  it.each(['task', 'lead'])('preserves %s note, claim and status after action failure', async kind => {
    render(kind === 'task' ? <TaskControls id="task" status="offen" note="" canClaim /> : <LeadWorkflow id="lead" status="neu" canClaim />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Не потерять текст' } });
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'in_arbeit' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Попробуйте снова'));
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('Не потерять текст');
    expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('in_arbeit');
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true);
  });
});
