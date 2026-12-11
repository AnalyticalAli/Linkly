import ArrowUpDown from 'lucide-react-native/icons/arrow-up-down';
import ChevronDown from 'lucide-react-native/icons/chevron-down';
import { View } from 'react-native';
import { Menu, MenuContent, MenuRadioGroup, MenuRadioItem, MenuTrigger } from '../components/menu';
import { Icon, T } from './base';

type Option = { value: string; label: string };

/** design.md 4.9: a text dropdown, or a round icon button for sorting. An empty value means "all". */
export function Select({ label, value, options, onChange, sort = false }: {
  label: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  sort?: boolean;
}) {
  const current = options.find((o) => o.value === value)?.label ?? '';
  return (
    <Menu>
      <MenuTrigger accessibilityLabel={`${label}: ${current}`}>
        {sort ? (
          <View className="h-12 w-12 items-center justify-center rounded-full bg-surface"><Icon as={ArrowUpDown} /></View>
        ) : (
          <View className="h-10 flex-row items-center gap-1">
            <T v="callout" className={value ? 'text-foreground' : 'text-muted'}>{current}</T>
            <Icon as={ChevronDown} size={16} className="text-muted" />
          </View>
        )}
      </MenuTrigger>
      <MenuContent align={sort ? 'end' : 'start'} width={220}>
        <MenuRadioGroup value={value} onValueChange={onChange}>
          {options.map((o) => <MenuRadioItem key={o.value} value={o.value}>{o.label}</MenuRadioItem>)}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}
