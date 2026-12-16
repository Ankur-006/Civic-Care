import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { TrackComplaintPage } from '../pages/TrackComplaintPage';
import { BeforeAfterComparison } from '../components/camera/BeforeAfterComparison';
import { ComplaintTimeline } from '../components/complaints/ComplaintTimeline';
import { ErrorBoundary } from '../components/ui/ErrorBoundary';
import { api } from '../services/api';

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'citizen-1', role: 'citizen', fullName: 'Test Citizen' },
  }),
}));

vi.mock('../context/NotificationContext', () => ({
  useNotifications: () => ({
    pushToast: vi.fn(),
    lastComplaintEvent: null,
  }),
}));

vi.mock('../components/map/CivicMap', () => ({
  CivicMap: ({ markers }) => <div data-testid="civic-map">Map markers: {markers.length}</div>,
}));

describe('Complaint Tracking & Resolution Regression Tests', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders resolved complaint with only an after_work image without crashing', async () => {
    vi.spyOn(api, 'get').mockResolvedValueOnce({
      complaint: {
        id: 'uuid-1',
        tracking_id: 'CC-2026-5D47F2',
        citizen_id: 'citizen-1',
        title: 'Broken Water Main Repaired',
        description: 'Pipe leak fixed by municipal crew.',
        status: 'resolved',
        severity: 'high',
        priority_score: 80,
        department_name: 'Water Supply Department',
        officer_name: 'Rajesh Verma',
        address: 'Connaught Place, New Delhi',
        device_lat: 28.6315,
        device_lng: 77.2167,
        resolved_at: '2026-12-16T10:00:00Z',
        images: [
          {
            id: 'img-after-1',
            stage: 'after_work',
            captureSource: 'camera',
            mimeType: 'image/jpeg',
            signedUrl: '/api/v1/files/signed?path=after.jpg',
          },
        ],
        history: [
          { id: 'h1', to_status: 'submitted', created_at: '2026-12-15T08:00:00Z', remarks: 'Reported' },
          { id: 'h2', to_status: 'resolved', created_at: '2026-12-16T10:00:00Z', remarks: 'Leak sealed cleanly', changed_by_role: 'municipal_officer', changed_by_name: 'Rajesh Verma' },
        ],
        comments: null,
        feedback: null,
      },
    });

    render(
      <MemoryRouter initialEntries={['/track/CC-2026-5D47F2']}>
        <Routes>
          <Route path="/track/:idOrTracking" element={<TrackComplaintPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('CC-2026-5D47F2')).toBeInTheDocument());
    expect(screen.getByText('Broken Water Main Repaired')).toBeInTheDocument();
    expect(screen.getAllByText('Resolved').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Leak sealed cleanly').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Resolution Evidence Photographs')).toBeInTheDocument();
    expect(screen.getByTestId('civic-map')).toHaveTextContent('Map markers: 1');
    expect(screen.getByRole('button', { name: /Reopen Complaint/i })).toBeInTheDocument();
  });

  it('renders Complaint Not Found page instead of blank screen on 404', async () => {
    const err = new Error('Complaint not found');
    err.status = 404;
    vi.spyOn(api, 'get').mockRejectedValueOnce(err);

    render(
      <MemoryRouter initialEntries={['/track/CC-2026-MISSING']}>
        <Routes>
          <Route path="/track/:idOrTracking" element={<TrackComplaintPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('Complaint Not Found')).toBeInTheDocument());
    expect(screen.getByText('CC-2026-MISSING')).toBeInTheDocument();
  });

  it('handles null history and all lifecycle statuses safely', () => {
    const statuses = ['submitted', 'acknowledged', 'assigned', 'in_progress', 'resolved', 'reopened'];
    for (const st of statuses) {
      const { unmount } = render(<ComplaintTimeline currentStatus={st} history={null} />);
      expect(screen.getByText('Complete Status History & Timestamps')).toBeInTheDocument();
      unmount();
    }
  });

  it('renders BeforeAfterComparison safely for before-only and both-before-and-after', () => {
    const { rerender } = render(
      <BeforeAfterComparison
        images={[{ id: '1', stage: 'initial', signedUrl: '/a.jpg', mimeType: 'image/jpeg' }]}
      />
    );
    expect(screen.getByText('Original Submitted Photographs')).toBeInTheDocument();

    rerender(
      <BeforeAfterComparison
        images={[
          { id: '1', stage: 'initial', signedUrl: '/a.jpg', mimeType: 'image/jpeg' },
          { id: '2', stage: 'after_work', signedUrl: '/b.jpg', mimeType: 'image/jpeg' },
        ]}
      />
    );
    expect(screen.getByText('Before & After Resolution Verification')).toBeInTheDocument();
  });

  it('catches render errors in ErrorBoundary instead of showing a blank page', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    function Boom() {
      throw new Error('Simulated render crash');
    }
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText(/Simulated render crash/i)).toBeInTheDocument();
    consoleSpy.mockRestore();
  });
});
