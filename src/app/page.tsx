'use client';

import { useEffect } from 'react';

export default function Home() {
  useEffect(() => {
    window.location.replace('/game/index.html');
  }, []);

  return (
    <div className="flex items-center justify-center min-h-screen bg-[#2b3a4c] text-white">
      <div className="text-center space-y-4">
        <h1 className="text-4xl font-bold italic">Dawn Circuit</h1>
        <p className="text-lg opacity-70">Loading race...</p>
        <div className="w-64 h-1 bg-white/20 mx-auto overflow-hidden">
          <div className="h-full bg-white animate-pulse" style={{ width: '60%' }} />
        </div>
      </div>
    </div>
  );
}