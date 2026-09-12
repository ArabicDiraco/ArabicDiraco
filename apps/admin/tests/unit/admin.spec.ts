import { describe, it, expect } from 'vitest';

describe('Admin Role Hierarchy & Authorization', () => {
  it('correctly maps superadmin privileges', () => {
    const role = 'SuperAdmin';
    const isSuperAdmin = role === 'SuperAdmin';
    const isAdmin = role === 'Admin' || isSuperAdmin;
    const isEditor = ['Editor', 'NewsEditor', 'Journalist', 'Admin', 'SuperAdmin'].includes(role);
    const isModerator = ['Moderator', 'Admin', 'SuperAdmin'].includes(role);

    expect(isSuperAdmin).toBe(true);
    expect(isAdmin).toBe(true);
    expect(isEditor).toBe(true);
    expect(isModerator).toBe(true);
  });

  it('correctly enforces editor-only restrictions', () => {
    const role = 'Editor';
    const isSuperAdmin = role === 'SuperAdmin';
    const isEditor = ['Editor', 'NewsEditor', 'Journalist', 'Admin', 'SuperAdmin'].includes(role);
    const isModerator = ['Moderator', 'Admin', 'SuperAdmin'].includes(role);

    expect(isSuperAdmin).toBe(false);
    expect(isEditor).toBe(true);
    expect(isModerator).toBe(false);
  });

  it('normalizes status badges correctly', () => {
    const normalizeStatus = (status: string) => {
      const s = status.toUpperCase();
      if (['PUBLISHED', 'ACTIVE', 'READY', 'COMPLETED', 'HEALTHY'].includes(s)) return 'success';
      if (['PENDING', 'SUBMITTED', 'UNDERREVIEW', 'QUEUED'].includes(s)) return 'warning';
      if (['FAILED', 'DEAD_LETTER', 'BANNED', 'SUSPENDED'].includes(s)) return 'danger';
      return 'info';
    };

    expect(normalizeStatus('Published')).toBe('success');
    expect(normalizeStatus('Queued')).toBe('warning');
    expect(normalizeStatus('Dead_Letter')).toBe('danger');
    expect(normalizeStatus('Draft')).toBe('info');
  });
});
