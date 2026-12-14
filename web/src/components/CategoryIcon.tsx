import { BedDouble, Plane, Ticket, TrainFront, Utensils } from 'lucide-react';
import type { ItemCategory } from '../types';

export function CategoryIcon({
  category,
  size = 14,
}: {
  category: ItemCategory;
  size?: number;
}) {
  switch (category) {
    case 'flight':
      return <Plane size={size} />;
    case 'accommodation':
      return <BedDouble size={size} />;
    case 'transportation':
      return <TrainFront size={size} />;
    case 'event':
      return <Ticket size={size} />;
    case 'food':
      return <Utensils size={size} />;
  }
}
