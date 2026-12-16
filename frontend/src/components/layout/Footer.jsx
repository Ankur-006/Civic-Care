import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Mail, Phone, MapPin } from 'lucide-react';

export function Footer() {
  return (
    <footer className="bg-slate-900 text-slate-300 border-t border-slate-800 mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
        <div>
          <div className="flex items-center gap-2 text-white font-bold text-lg mb-3">
            <ShieldCheck className="w-5 h-5 text-tealcare-500" />
            <span>CivicCare</span>
          </div>
          <p className="text-sm text-slate-400 leading-relaxed">
            AI-powered crowdsourced civic issue reporting, transparent SLA escalation, and citizen-verified municipal resolution.
          </p>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-white uppercase tracking-wider mb-3">Platform</h3>
          <ul className="space-y-2 text-sm">
            <li><Link to="/report?camera=1" className="hover:text-white">Capture & Report</Link></li>
            <li><Link to="/track" className="hover:text-white">Track Complaint</Link></li>
            <li><Link to="/map" className="hover:text-white">Live Civic Map</Link></li>
            <li><Link to="/community" className="hover:text-white">Community Hub</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-white uppercase tracking-wider mb-3">Governance</h3>
          <ul className="space-y-2 text-sm">
            <li><Link to="/auth" className="hover:text-white">Citizen & Officer Portal</Link></li>
            <li><Link to="/leaderboard" className="hover:text-white">Civic Leaderboard</Link></li>
            <li><a href="/api/docs" target="_blank" rel="noreferrer" className="hover:text-white">REST API / OpenAPI Docs</a></li>
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-white uppercase tracking-wider mb-3">Municipal Helpdesk</h3>
          <ul className="space-y-2 text-sm text-slate-400">
            <li className="flex items-center gap-2"><Phone className="w-4 h-4 text-tealcare-500" /> Helpline: 1800-CIVIC-CARE (Demo)</li>
            <li className="flex items-center gap-2"><Mail className="w-4 h-4 text-tealcare-500" /> support@civiccare.demo</li>
            <li className="flex items-center gap-2"><MapPin className="w-4 h-4 text-tealcare-500" /> Central Civic Command Center</li>
          </ul>
        </div>
      </div>

      <div className="border-t border-slate-800 py-4 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} CivicCare Platform • WCAG 2.2 AA Accessible • PWA Offline Enabled
      </div>
    </footer>
  );
}

