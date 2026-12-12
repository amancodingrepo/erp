import {DoorOpen,Armchair,ArrowLeftRight,BarChart3,BookOpen,BookPlus,CalendarClock,ClipboardCheck,FolderTree,IndianRupee,Laptop,LayoutDashboard,Newspaper,PlayCircle,Radio,Settings,ShoppingCart,Users,Wrench} from 'lucide-react';
export const librarySections = [
  {
    label: 'CORE LIBRARY',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'catalog', label: 'Catalog & Books', icon: BookOpen, chevron: true },
      { id: 'racks', label: 'Racks & Shelves', icon: FolderTree, chevron: true },
      { id: 'circulation', label: 'Circulation Desk', icon: ArrowLeftRight, chevron: true },
      { id: 'rfid-hub', label: 'RFID & Smart Kiosk', icon: Radio },
      { id: 'footfall', label: 'Footfall & Gate Log', icon: DoorOpen },
      { id: 'reservations', label: 'Reservations & Holds', icon: CalendarClock },
    ],
  },
  {
    label: 'MEMBERS & OPERATIONS',
    items: [
      { id: 'members', label: 'Members & Cards', icon: Users, chevron: true },
      { id: 'fines', label: 'Fines & Payments', icon: IndianRupee },
      { id: 'acquisitions', label: 'Acquisitions & POs', icon: ShoppingCart },
      { id: 'requests', label: 'ILL & Book Requests', icon: BookPlus },
      { id: 'serials', label: 'Serials & Journals', icon: Newspaper },
    ],
  },
  {
    label: 'INVENTORY & GOVERNANCE',
    items: [
      { id: 'digital', label: 'Digital E-Library', icon: Laptop },
      { id: 'binding', label: 'Binding & Repair', icon: Wrench },
      { id: 'audit', label: 'Stock Audit & Weeding', icon: ClipboardCheck },
      { id: 'reading-room', label: 'Reading Room & Seats', icon: Armchair },
      { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
      { id: 'settings', label: 'Library Settings', icon: Settings },
      { id: 'walkthrough', label: 'Walkthrough & PDF', icon: PlayCircle },
    ],
  },
];


export const libraryPageIds = librarySections.flatMap(section=>section.items.map(item=>item.id));
export const validLibraryPage = page => libraryPageIds.includes(page);
export const readLibraryPage = search => {const page=new URLSearchParams(search).get('libraryPage');return validLibraryPage(page)?page:'dashboard';};
export function libraryHref(page){
 const url=new URL(window.location.href);
 url.searchParams.delete('view');url.searchParams.set('module','Library Management');url.searchParams.set('libraryPage',validLibraryPage(page)?page:'dashboard');
 return url.pathname+url.search;
}
export function navigateLibrary(page){
 if(!validLibraryPage(page))return;
 const href=libraryHref(page);if(href!==window.location.pathname+window.location.search)window.history.pushState({},'',href);
 window.dispatchEvent(new Event('library:navigate'));
}
