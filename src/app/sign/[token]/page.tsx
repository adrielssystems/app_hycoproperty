import { Suspense } from 'react';
import NativeLeaseSignClient from './NativeLeaseSignClient';

export default function NativeLeaseSignPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#070D18] text-white flex items-center justify-center p-6 text-xs">
          Loading Lease Agreement...
        </div>
      }
    >
      <NativeLeaseSignClient />
    </Suspense>
  );
}
