import { Colors } from '../theme/tokens';
import type { NodePillar } from '../types';

export interface TemplateDefinition {
  title: string;
  icon: string;
  color: string;
  description?: string;
  children?: TemplateDefinition[];
}

export const CORE_STARTER_TEMPLATES: TemplateDefinition[] = [
  {
    title: 'Entertainment',
    icon: 'film-outline',
    color: Colors.tier.solarSystem,
    description: 'Anime, games, movies, and reading',
    children: [
      {
        title: 'Anime',
        icon: 'tv-outline',
        color: Colors.tier.solarSystem,
        description: 'Anime series you are watching or finished',
      },
      {
        title: 'Games',
        icon: 'game-controller-outline',
        color: Colors.tier.planet,
        description: 'Games played, active, or queued',
      },
      {
        title: 'Movies & Series',
        icon: 'film-outline',
        color: Colors.tier.galaxy,
        description: 'Films and shows to watch or rate',
      },
      {
        title: 'Reading',
        icon: 'book-outline',
        color: Colors.tier.moon,
        description: 'Books, manga, and articles',
      },
    ],
  },
  {
    title: 'Work',
    icon: 'briefcase-outline',
    color: Colors.tier.core,
    description: 'Career, tasks, and work notes',
    children: [
      {
        title: 'Tasks',
        icon: 'checkbox-outline',
        color: Colors.semantic.success,
        description: 'Action items and to-dos',
      },
      {
        title: 'Notes',
        icon: 'document-text-outline',
        color: Colors.tier.core,
        description: 'Meetings, decisions, and work references',
      },
    ],
  },
  {
    title: 'Projects',
    icon: 'rocket-outline',
    color: Colors.tier.galaxy,
    description: 'Personal builds, side projects, and experiments',
  },
  {
    title: 'Study',
    icon: 'school-outline',
    color: Colors.tier.planet,
    description: 'Courses and study notes',
    children: [
      {
        title: 'Notes',
        icon: 'document-text-outline',
        color: Colors.tier.planet,
        description: 'Reference notes and summaries',
      },
      {
        title: 'Courses',
        icon: 'school-outline',
        color: Colors.tier.galaxy,
        description: 'Courses and learning tracks',
      },
    ],
  },
  {
    title: 'Food',
    icon: 'restaurant-outline',
    color: Colors.tier.galaxy,
    description: 'Favorite dishes, restaurants, and recipes',
    children: [
      {
        title: 'Liked',
        icon: 'heart-outline',
        color: Colors.semantic.danger,
        description: 'Dishes and restaurants you loved',
      },
      {
        title: 'Disliked',
        icon: 'thumbs-down-outline',
        color: Colors.text.muted,
        description: 'Dishes and spots to skip next time',
      },
      {
        title: 'Want to Try',
        icon: 'bookmark-outline',
        color: Colors.tier.core,
        description: 'Places and recipes to try next',
      },
    ],
  },
];

export const SOUL_STARTER_TEMPLATES: TemplateDefinition[] = [
  {
    title: 'Identity',
    icon: 'person-outline',
    color: Colors.pillar.soul,
    description: 'Core values, principles, and personal rules',
  },
  {
    title: 'Preferences',
    icon: 'options-outline',
    color: Colors.pillar.soul,
    description: 'Tastes, defaults, and personal workflows',
  },
  {
    title: 'Habits',
    icon: 'repeat-outline',
    color: Colors.pillar.soul,
    description: 'Daily, weekly, and ongoing routines',
  },
];

export const GEAR_STARTER_TEMPLATES: TemplateDefinition[] = [
  {
    title: 'Tech & Desk',
    icon: 'laptop-outline',
    color: Colors.pillar.gear,
    description: 'Laptops, monitors, peripherals, and desk setup',
  },
  {
    title: 'Electronics & DIY',
    icon: 'hardware-chip-outline',
    color: Colors.pillar.gear,
    description: 'Microcontrollers, tools, parts, and repair logs',
  },
  {
    title: 'Vehicles',
    icon: 'car-outline',
    color: Colors.pillar.gear,
    description: 'Cars, bikes, service intervals, and parts',
  },
];

export const PILLAR_STARTER_TEMPLATES: Record<NodePillar, TemplateDefinition[]> = {
  core: CORE_STARTER_TEMPLATES,
  soul: SOUL_STARTER_TEMPLATES,
  gear: GEAR_STARTER_TEMPLATES,
};

export const STARTER_TEMPLATES = CORE_STARTER_TEMPLATES;
