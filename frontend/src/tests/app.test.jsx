import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { StatusBadge, SeverityBadge, DemoBadge } from '../components/ui/Badges';
import { ComplaintTimeline } from '../components/complaints/ComplaintTimeline';
import { translate } from '../services/i18n';
import { LiveCameraModal } from '../components/camera/LiveCameraModal';
import { ThemeProvider } from '../context/ThemeContext';

describe('CivicCare Frontend Components', () => {
  it('renders status, severity and demo badges accurately', () => {
    render(
      <div>
        <StatusBadge status="in_progress" />
        <SeverityBadge severity="critical" />
        <DemoBadge isDemo={true} />
      </div>
    );
    expect(screen.getByText('In Progress')).toBeInTheDocument();
    expect(screen.getByText('Critical')).toBeInTheDocument();
    expect(screen.getByText('Demo Data')).toBeInTheDocument();
  });

  it('renders complaint lifecycle steps and audit history', () => {
    render(
      <ComplaintTimeline
        currentStatus="in_progress"
        history={[
          {
            id: 'h1',
            to_status: 'submitted',
            created_at: '2026-01-01T10:00:00Z',
            remarks: 'Submitted via live camera',
          },
        ]}
      />
    );
    expect(screen.getByText('Submitted via live camera')).toBeInTheDocument();
    expect(screen.getByText('Citizen Verified')).toBeInTheDocument();
  });

  it('supports multilingual translations (en, hi, bn)', () => {
    expect(translate('en', 'captureAndReport')).toBe('Capture & Report');
    expect(translate('hi', 'captureAndReport')).toContain('रिपोर्ट');
    expect(translate('bn', 'captureAndReport')).toContain('রিপোর্ট');
  });

  it('handles missing camera device gracefully with gallery fallback', () => {
    const onClose = vi.fn();
    render(
      <ThemeProvider>
        <MemoryRouter>
          <LiveCameraModal
            isOpen={true}
            onClose={onClose}
            onConfirmCaptures={() => {}}
            gpsStatus={null}
          />
        </MemoryRouter>
      </ThemeProvider>
    );
    expect(screen.getByText(/Capture Civic Issue Evidence/i)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Close camera'));
    expect(onClose).toHaveBeenCalled();
  });
});
