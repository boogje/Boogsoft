import { ClipboardList, Coffee, Megaphone, PersonStanding } from 'lucide-react';
import { CategoryId } from '../types/observation';

interface CategoryIconProps {
  catId: CategoryId;
  className?: string;
}

export function CategoryIcon({ catId, className = 'w-4 h-4' }: CategoryIconProps) {
  switch (catId) {
    case 0:
      return <ClipboardList className={className} aria-hidden="true" />;
    case 1:
      return <Megaphone className={className} aria-hidden="true" />;
    case 2:
      return <PersonStanding className={className} aria-hidden="true" />;
    case 3:
      return <Coffee className={className} aria-hidden="true" />;
  }
}
