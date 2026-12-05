import React from 'react';
import { UserCheck } from 'lucide-react';
import { useInvora } from '../../lib/store';
import { ClayCard } from './ClayCard';

export const OperatorPicker: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { currentUser } = useInvora();

  return (
    <ClayCard variant="mint" padding={compact ? 'sm' : 'md'} className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#0B5E3B] text-white">
          <UserCheck className="h-5 w-5" strokeWidth={2.4} />
        </div>
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wide text-[#0B5E3B]">Operator Pelaksana</p>
          <p className="text-xs font-bold text-[#0B5E3B]">
            {currentUser ? `${currentUser.name} (NIK ${currentUser.nik})` : 'Belum masuk'}
          </p>
        </div>
      </div>
      {currentUser && (
        <span className="rounded-full bg-[#0B5E3B] px-3 py-1 text-[10px] font-extrabold uppercase text-white">
          {currentUser.role}
        </span>
      )}
    </ClayCard>
  );
};
