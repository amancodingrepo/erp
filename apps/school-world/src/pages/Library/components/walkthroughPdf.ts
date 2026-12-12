import {totalBookValuation} from '../libraryValues';
import { jsPDF } from 'jspdf';
import { LibraryModuleId } from '../types';

export type GuideLang = 'hinglish' | 'english' | 'hindi';

export interface ModuleGuideItem {
  id: Exclude<LibraryModuleId, 'walkthrough'>;
  order: number;
  title: string;
  section: 'CORE LIBRARY' | 'MEMBERS & OPERATIONS' | 'INVENTORY & GOVERNANCE';
  accent: string;
  keyButtons: string[];
  nextStepId: Exclude<LibraryModuleId, 'walkthrough'>;
  nextStepLabel: string;
  summaryEn: string;
  summaryHi: string;
  summaryHindi: string;
  stepsEn: string[];
  stepsHi: string[];
  stepsHindi: string[];
  previewKind:
    | 'dashboard'
    | 'catalog'
    | 'racks'
    | 'circulation'
    | 'rfid-hub'
    | 'footfall'
    | 'reservations'
    | 'members'
    | 'fines'
    | 'acquisitions'
    | 'requests'
    | 'serials'
    | 'digital'
    | 'binding'
    | 'audit'
    | 'reading-room'
    | 'reports'
    | 'settings';
}

export const MODULE_GUIDES: ModuleGuideItem[] = [
  {
    id: 'dashboard',
    order: 1,
    title: 'Dashboard & Quick Desk',
    section: 'CORE LIBRARY',
    accent: '#2563eb',
    keyButtons: ['Quick Issue Book', 'Circulation Desk', 'Scan', 'Return Book', 'Visual Reports'],
    nextStepId: 'catalog',
    nextStepLabel: 'Catalog & Books',
    summaryEn:
      'Command center showing 6 color-coded stock KPIs, clickable Desk Alerts links (Ready Holds, Pending POs, Expiring Journals), instant barcode/member lookup, category chart, and 1-click Return Book.',
    summaryHi:
      'Poori library ka live overview yahan dikhta hai: 6 colourful KPI cards, Desk Alerts links (Ready Holds, Pending POs, Expiring Journals), instant barcode/member search, aur 1-click Return Book.',
    summaryHindi:
      'पूरी लाइब्रेरी का लाइव ओवरव्यू यहाँ दिखता है: 6 रंगीन KPI कार्ड, क्लिक करने योग्य Desk Alerts लिंक (Ready Holds, Pending POs, Expiring Journals), तुरंत बारकोड/सदस्य खोज और 1-क्लिक Return Book।',
    stepsEn: [
      'Check the 6 color-coded KPI cards for Catalog Stock, Available Now, Issued Out, Overdue Loans, Unpaid Fines, and Members & Seats.',
      'Click any Desk Alert link (Ready Holds, Pending POs, or Expiring Journals) below the KPI strip to open that module directly.',
      'Type ACC-1001, a book title, Rack/Shelf, or member card (MEM-2026-001) in Quick Lookup, or use "Scan", "Circulation Desk", and "Issue Book".',
      'Use "Quick Issue Book" at top-right, "Return Book" in the Overdue Watchlist table, or "Visual Reports" for charts.',
    ],
    stepsHi: [
      'Top ke 6 colourful KPI cards se turant dekhein Catalog Stock, Available Now, Issued Out, Overdue Loans, Unpaid Fines aur Members & Seats.',
      'KPI cards ke neeche Desk Alerts strip mein Ready Holds, Pending POs ya Expiring Journals link par click karke seedha us page par jaayein.',
      'Quick Lookup box mein ACC-1001, book name, Rack/Shelf ya MEM-2026-001 search karein, ya "Scan", "Circulation Desk" aur "Issue Book" buttons use karein.',
      'Top-right mein "Quick Issue Book", Overdue Watchlist table mein "Return Book", ya charts ke liye "Visual Reports" kholein.',
    ],
    stepsHindi: [
      'ऊपर के 6 रंगीन KPI कार्ड से तुरंत देखें Catalog Stock, Available Now, Issued Out, Overdue Loans, Unpaid Fines और Members & Seats।',
      'KPI कार्ड के नीचे Desk Alerts पट्टी में Ready Holds, Pending POs या Expiring Journals लिंक पर क्लिक करके सीधे उस मॉड्यूल पर जाएँ।',
      'Quick Lookup बॉक्स में ACC-1001, किताब का नाम, Rack/Shelf या MEM-2026-001 खोजें, या "Scan", "Circulation Desk" और "Issue Book" बटन उपयोग करें।',
      'ऊपर दाईं ओर "Quick Issue Book", Overdue Watchlist तालिका में "Return Book" या चार्ट देखने के लिए "Visual Reports" खोलें।',
    ],
    previewKind: 'dashboard',
  },
  {
    id: 'catalog',
    order: 2,
    title: 'Catalog & Book Register',
    section: 'CORE LIBRARY',
    accent: '#16a34a',
    keyButtons: ['Add Book', 'Accession Register PDF', 'MARC21 / Z39.50', 'Bulk Import CSV', 'Barcode Labels PDF'],
    nextStepId: 'racks',
    nextStepLabel: 'Racks & Shelves',
    summaryEn:
      'Master register of every book title and individual physical copy (accession number & barcode). Supports 1-click "Fetch ISBN" auto-fill, CSV bulk import with duplicate detection, Barcode Labels PDF, and shelf filtering.',
    summaryHi:
      'Library ki sabhi books aur unki individual copies (Accession No. & Barcode) yahan manage hoti hain. Ismein 1-click "Fetch ISBN" auto-fill, Barcode Labels PDF print aur CSV bulk upload milta hai.',
    summaryHindi:
      'लाइब्रेरी की सभी किताबें और उनकी प्रत्येक फिजिकल कॉपी (Accession No. और Barcode) यहाँ प्रबंधित होती हैं। इसमें 1-क्लिक "Fetch ISBN" ऑटो-फिल, Barcode Labels PDF प्रिंट और CSV बल्क अपलोड मिलता है।',
    stepsEn: [
      'Click "Add Book", type an ISBN and click "Fetch ISBN" to auto-fill title/author/publisher, or enter shelf placement and copies manually.',
      'Click "Bulk Import CSV" to download a template CSV, upload your spreadsheet, preview valid/duplicate ISBNs, and import in bulk.',
      'Filter by Category, Rack, Shelf, Stock, "Low stock", or "Camera Scan", and switch between "By Title" and "Accession Copies" tabs.',
      'Click any book title or eye icon to inspect copy barcodes, add extra copies, edit details, or directly Issue / Place Hold.',
    ],
    stepsHi: [
      '"Add Book" kholkar ISBN daalein aur "Fetch ISBN" se book ki details auto-fill karein, ya rack/shelf aur copies manually add karein.',
      'Zyada books ek saath daalne ke liye "Bulk Import CSV" click karein -> CSV upload karein -> preview check karke Import karein.',
      'Category, Rack, Shelf, "Low stock" ya "Camera Scan" se filter karein, aur "By Title" aur "Accession Copies" tabs mein har copy ka barcode dekhein.',
      'Kisi book title ya eye icon par click karke copy barcodes dekhein, nayi copy add karein, edit karein, ya seedha Issue / Hold karein.',
    ],
    stepsHindi: [
      '"Add Book" खोलकर ISBN नंबर डालें और "Fetch ISBN" पर क्लिक करके किताब की जानकारी ऑटो-फिल करें, या रैक/शेल्फ और कॉपियां मैन्युअली जोड़ें।',
      'एक साथ ज़्यादा किताबें जोड़ने के लिए "Bulk Import CSV" क्लिक करें → सैंपल CSV अपलोड करें → प्रीव्यू देखकर Import करें।',
      'Category, Rack, Shelf, "Low stock" या "Camera Scan" से फ़िल्टर करें, और "By Title" व "Accession Copies" टैब में हर कॉपी का बारकोड देखें।',
      'किसी भी किताब या आँख (eye) आइकन पर क्लिक करके कॉपी बारकोड देखें, अतिरिक्त कॉपी जोड़ें, एडिट करें या सीधे Issue / Hold करें।',
    ],
    previewKind: 'catalog',
  },
  {
    id: 'racks',
    order: 3,
    title: 'Racks & Shelves',
    section: 'CORE LIBRARY',
    accent: '#0891b2',
    keyButtons: ['Create Rack', 'Create Shelf', 'Inspect', 'Browse in Catalog', 'Audit This Rack'],
    nextStepId: 'circulation',
    nextStepLabel: 'Circulation Desk',
    summaryEn:
      'Organizes physical library floor wings, racks (e.g. R-A1), and shelf levels with live capacity progress bars, book relocation, and direct rack-wise stock audit.',
    summaryHi:
      'Library ke physical floors, Racks (jaise R-A1) aur Shelves ka map yahan banta hai. Har shelf ki capacity progress bar aur us par rakhi books yahan dikhti hain.',
    summaryHindi:
      'लाइब्रेरी के फिजिकल फ्लोर, रैक (जैसे R-A1) और शेल्फ का नक्शा यहाँ बनता है। हर शेल्फ की क्षमता (capacity progress bar) और उस पर रखी किताबें यहाँ लाइव दिखती हैं।',
    stepsEn: [
      'Click "Create Rack" to add a rack code (e.g. R-B2), floor/wing, subject section, and auto-generate initial shelves.',
      'Click "Create Shelf" (or "+ Shelf" on a rack card) to add extra levels with custom capacity limits.',
      'Switch between "Rack Directory" and "Shelf Matrix" tabs, then click "Inspect" (rack) or "Books" (shelf) to view titles and reassign shelves.',
      'Inside the inspector modal, click "Browse in Catalog" to filter Catalog by that location, or "Audit This Rack" / "Audit This Shelf" to verify stock.',
    ],
    stepsHi: [
      '"Create Rack" par click karke naya Rack code (jaise R-B2), Floor aur subject section banayein - shelves apne aap generate ho jaati hain.',
      'Extra shelf jodne ke liye "Create Shelf" (ya rack par "+ Shelf") use karein aur capacity limit set karein.',
      '"Rack Directory" aur "Shelf Matrix" tabs dekhein, aur rack par "Inspect" ya shelf par "Books" click karke books kisi doosre shelf par move karein.',
      'Inspector ke andar "Browse in Catalog" se us rack/shelf ki books dekhein ya "Audit This Rack" / "Audit This Shelf" se stock check shuru karein.',
    ],
    stepsHindi: [
      '"Create Rack" पर क्लिक करके नया रैक कोड (जैसे R-B2), फ्लोर और विषय सेक्शन बनाएँ — प्रारंभिक शेल्फ अपने आप बन जाती हैं।',
      'अतिरिक्त शेल्फ जोड़ने के लिए "Create Shelf" (या रैक पर "+ Shelf") उपयोग करें और क्षमता सीमा (capacity limit) सेट करें।',
      '"Rack Directory" और "Shelf Matrix" टैब देखें, तथा रैक पर "Inspect" या शेल्फ पर "Books" क्लिक करके किताबों को दूसरे शेल्फ पर शिफ्ट करें।',
      'इंस्पेक्टर विंडो के अंदर "Browse in Catalog" से उस स्थान की किताबें देखें या "Audit This Rack" से स्टॉक जांच शुरू करें।',
    ],
    previewKind: 'racks',
  },
  {
    id: 'circulation',
    order: 4,
    title: 'Circulation Desk (Issue / Return)',
    section: 'CORE LIBRARY',
    accent: '#db2777',
    keyButtons: ['Issue Book', 'Book Bank / Bulk Issue', 'Send Overdue Alerts', 'Scan to Return', 'Return', 'Renew'],
    nextStepId: 'rfid-hub',
    nextStepLabel: 'RFID & Smart Kiosk',
    summaryEn:
      'Daily front-desk counter supporting Open Access or Membership issue, Book Bank / Bulk Class-Set issue, Fast Scan-to-Issue/Return, holiday-aware due dates & late fines, and overdue alert dispatch.',
    summaryHi:
      'Daily library counter jahan Open Access ya Membership issue, Book Bank / Bulk Issue (class sets), Fast Scan counter, holiday-adjusted due date / late fine aur overdue alerts dispatch milta hai.',
    summaryHindi:
      'दैनिक लाइब्रेरी काउंटर जहाँ Open Access या Membership इश्यू, Book Bank / Bulk Issue (क्लास सेट), Fast Scan काउंटर, रविवार व छुट्टियों को छोड़कर लेट फाइन गणना और ओवरड्यू अलर्ट भेजने की सुविधा मिलती है।',
    stepsEn: [
      'Use "Issue Book" (supports Quick Student/Staff in Open Access mode), "Book Bank / Bulk Issue" for class sets, or the Fast Counter ("Scan to Issue" / "Scan to Return").',
      'Filter loans with "All", "Active", "Overdue", and "Returned" tabs or toggle "Overdue only".',
      'Click "Return" on an issued loan to inspect condition (Good/Fair/Damaged) - overdue fines automatically exclude configured Sundays/holidays.',
      'Use "Renew" to extend due dates, "Send Overdue Alerts" (or mail icon -> WhatsApp/Email/Webhook), print icon, or "Export CSV".',
    ],
    stepsHi: [
      'Top-right mein "Issue Book" (Open Access mein direct Name + Roll/Dept se), class set ke liye "Book Bank / Bulk Issue", ya Fast Counter ("Scan to Issue" / "Scan to Return") use karein.',
      'Loans filter karne ke liye "All", "Active", "Overdue", "Returned" tabs ya "Overdue only" toggle button use karein.',
      'Book wapas aane par "Return" click karein - late fine Sundays aur chhuttiyon ko chhodkar apne aap calculate hota hai.',
      'Date badhane ke liye "Renew", sabko reminder bhejne ke liye "Send Overdue Alerts" (ya mail icon -> WhatsApp/Email/Webhook), print slip ya "Export CSV" use karein.',
    ],
    stepsHindi: [
      'सिंगल इश्यू के लिए "Issue Book" (Open Access में सीधे नाम + रोल/विभाग से), क्लास सेट के लिए "Book Bank / Bulk Issue", या Fast Counter ("Scan to Issue" / "Scan to Return") उपयोग करें।',
      'लोन फ़िल्टर करने के लिए "All", "Active", "Overdue", "Returned" टैब या "Overdue only" बटन उपयोग करें।',
      'किताब वापस आने पर "Return" क्लिक करें — रविवार और छुट्टियों को छोड़कर लेट फाइन अपने आप गणना होकर जुड़ जाता है।',
      'तिथि बढ़ाने के लिए "Renew", रिमाइंडर भेजने के लिए "Send Overdue Alerts" (या मेल आइकन → WhatsApp/Email/Webhook) व प्रिंट/CSV एक्सपोर्ट उपयोग करें।',
    ],
    previewKind: 'circulation',
  },
  {
    id: 'rfid-hub',
    order: 5,
    title: 'RFID & Smart Kiosk',
    section: 'CORE LIBRARY',
    accent: '#4f46e5',
    keyButtons: ["Connect USB/Serial RFID", "Auto-Issue", "Auto-Return", "Verify Gate Pass", "Save Book RFID Tag"],
    nextStepId: 'reservations',
    nextStepLabel: 'Reservations & Holds',
    summaryEn: "Read compatible USB HID or Web Serial RFID input, pair saved tags, and perform server-validated kiosk, gate-record and UHF audit workflows. Physical EAS device state is not asserted without hardware acknowledgement.",
    summaryHi: "Compatible USB HID ya Web Serial reader se tags padhein, saved records se pair karein aur server-validated kiosk, gate log aur UHF audit karein. Hardware acknowledgement ke bina physical EAS state ka claim nahi hota.",
    summaryHindi:
      'कॉन्टैक्टलेस RFID हब जहाँ USB और Web Serial रीडर के साथ Rapid Kiosk (Auto-Issue / Auto-Return), EAS एग्जिट गेट सुरक्षा अलार्म verdict जांच, RFID टैग पेयरिंग और saved scans का बल्क शेल्फ ऑडिट होता है।',
    stepsEn: ["Connect a compatible USB/Serial RFID reader when supported, or use its keyboard input. Connection and camera failures are shown honestly; scan sound is optional.", "In \"Rapid RFID Kiosk\", explicitly scan or select the saved member, choose Issue or Return, and scan the saved copy tag. Success appears only after the database operation commits.", "In \"EAS Security Gate\", enter a gate name and scan a UID, then use \"Verify Gate Pass\". The database verdict and timestamp are saved; this does not arm or disarm physical hardware.", "Use tag pairing to bind one UID to one saved copy or member. For UHF audit, select an active audit session and submit only its saved scanned copies for server reconciliation."],
    stepsHi: ["Supported USB/Serial RFID reader connect karein ya keyboard input use karein. Connection/camera ki dikkat saaf dikhegi; sound optional hai.", "\"Rapid RFID Kiosk\" mein saved member khud scan/select karein, Issue ya Return chunein aur saved copy tag scan karein. Database save ke baad hi success dikhega.", "\"EAS Security Gate\" mein gate name aur UID daal kar \"Verify Gate Pass\" karein. Verdict/time database mein save hote hain; physical hardware arm/disarm nahi hota.", "Tag pairing se ek UID ko ek saved copy ya member se jodein. UHF audit mein active session chunein aur usi session ki scanned copies server se verify karayein."],
    stepsHindi: [
      'ऊपर दाईं ओर "Connect USB/Serial RFID" से रीडर कनेक्ट करें (USB कीबोर्ड वेज रीडर बिना ड्राइवर के तुरंत चलता है) और स्कैन बीप साउंड ऑन/ऑफ करें।',
      '"Rapid RFID Kiosk" टैब में सदस्य का स्मार्ट कार्ड टैप करके "Load" करें, "Auto-Issue" या "Auto-Return" चुनें और किताब का टैग टैप करके तुरंत लेन-देन करें।',
      '"EAS Security Gate" टैब में "Verify Gate Pass"  से जांचें कि एग्जिट गेट पर किताब अधिकृत है या database ALARM verdict आएगा; physical gate hardware अलग से verify करें।',
      '"Tag Pairing & UHF Audit" टैब में "Save Book RFID Tag", "Bind Member Smart Card" और बल्क UHF जांच के लिए "Reconcile & Mark Verified" उपयोग करें।',
    ],
    previewKind: 'rfid-hub',
  },
  {
    id: 'footfall',
    order: 6,
    title: 'Footfall & Gate Log',
    section: 'CORE LIBRARY',
    accent: '#0d9488',
    keyButtons: ['Record Entry', 'Auto-Toggle Check-Out', 'Mark Exit', 'Export Daily CSV'],
    nextStepId: 'reservations',
    nextStepLabel: 'Reservations & Holds',
    summaryEn:
      'Daily library gate register tracking student/staff entry and exit times, visit purposes, ID-card / RFID gate swipe toggle, currently inside headcount, and daily audit CSV.',
    summaryHi:
      'Rozana library mein aane-jaane wale students aur staff ka gate attendance register. Card/RFID swipe se Entry-Exit toggle hota hai, inside count dikhta hai aur CSV export milta hai.',
    summaryHindi:
      'दैनिक लाइब्रेरी फुटफॉल व गेट एंट्री-एग्ज़िट रजिस्टर। कार्ड/RFID स्कैन से तुरंत चेक-इन या चेक-आउट टॉगल होता है और अंदर मौजूद छात्रों/स्टाफ की लाइव गिनती दिखती है।',
    stepsEn: [
      'Scan a Student/Staff card number, Roll No, or RFID UID and press "Record Entry / Toggle".',
      'Scanning the same active card again automatically logs their Exit time and marks them Exited.',
      'Use Purpose filter chips (Reading Room, Book Issue/Return, Reference, Computer/OPAC) to analyze gate traffic.',
      'Click "Export CSV" to download daily accreditation/NAAC footfall attendance sheets.',
    ],
    stepsHi: [
      'Card No., Roll No. ya RFID UID scan karke "Record Entry" dabaein — walk-in visitor ka naam bhi daal sakte hain.',
      'Wahi card dobara scan karne par automatic Exit time mark ho jaata hai.',
      'Purpose filter se dekhein ki kitne log Reading Room, Issue/Return ya E-Library ke liye aaye.',
      'Audit report ke liye "Export CSV" se daily attendance sheet download karein.',
    ],
    stepsHindi: [
      'कार्ड नंबर, रोल नंबर या RFID UID स्कैन करके "Record Entry" दबाएँ या वॉक-इन विज़िटर दर्ज करें।',
      'अंदर मौजूद विज़िटर का कार्ड दोबारा स्कैन करने पर उनका एग्ज़िट समय अपने आप दर्ज हो जाता है।',
      'उद्देश्य फ़िल्टर से रीडिंग रूम, इश्यू/रिटर्न या ई-लाइब्रेरी विज़िट देखें।',
      'दैनिक निरीक्षण रिपोर्ट के लिए "Export CSV" से उपस्थिति शीट डाउनलोड करें।',
    ],
    previewKind: 'footfall',
  },
  {
    id: 'reservations',
    order: 7,
    title: 'Reservations & Holds',
    section: 'CORE LIBRARY',
    accent: '#7c3aed',
    keyButtons: ['Place Hold', 'Notify Ready', 'Issue Now', 'Cancel'],
    nextStepId: 'members',
    nextStepLabel: 'Members & Cards',
    summaryEn:
      'Manages member waiting queues for books currently issued out. Tracks queue priority, marks returned holds ready for pickup with expiry date, and converts holds straight into loans.',
    summaryHi:
      'Jab koi book issued ho aur doosre member ko chahiye ho, toh yahan Hold/Reservation queue banti hai. Book wapas aate hi use Notify Ready karke Issue Now kar sakte hain.',
    summaryHindi:
      'जब किसी किताब की सभी कॉपियां जारी (issued) हों और दूसरे सदस्य को चाहिए हो, तो यहाँ प्रतीक्षा सूची (Reservation Queue) बनती है। किताब वापस आते ही उसे Notify Ready करके सीधे Issue Now कर सकते हैं।',
    stepsEn: [
      'Click "Place Hold" and choose the requested title and member to add them to the waiting queue.',
      'Once a copy is returned to the desk, click "Notify Ready" - pickup expiry date is assigned automatically.',
      'When the member arrives to collect, click "Issue Now" to open pre-filled Circulation checkout.',
      'Use "Cancel" if a patron no longer needs the reserved book.',
    ],
    stepsHi: [
      '"Place Hold" se member aur book select karke waiting queue mein add karein.',
      'Book available hote hi "Notify Ready" click karein - pickup deadline date apne aap set ho jaati hai.',
      'Member aane par "Issue Now" dabate hi Circulation checkout khul jaata hai aur book issue ho jaati hai.',
      'Agar member mana kar de toh "Cancel" se hold remove karein.',
    ],
    stepsHindi: [
      '"Place Hold" बटन से सदस्य और किताब चुनकर वेटिंग क्यू में जोड़ें।',
      'किताब काउंटर पर वापस आते ही "Notify Ready" पर क्लिक करें — पिकअप की अंतिम तिथि अपने आप सेट हो जाती है।',
      'सदस्य के किताब लेने आने पर "Issue Now" दबाते ही Circulation चेकआउट प्री-फ़िल्ड खुल जाता है।',
      'यदि सदस्य को किताब नहीं चाहिए तो "Cancel" से होल्ड अनुरोध हटा दें।',
    ],
    previewKind: 'reservations',
  },
  {
    id: 'members',
    order: 7,
    title: 'Members & ID Cards',
    section: 'MEMBERS & OPERATIONS',
    accent: '#9333ea',
    keyButtons: ['Add Member', 'Issue Book', 'Print ID Card', 'No-Dues PDF', 'Renew +1 Yr'],
    nextStepId: 'fines',
    nextStepLabel: 'Fines & Payments',
    summaryEn:
      'Directory of students, faculty, researchers, and staff with unique card numbers (MEM-2026-XXX), loan limits, active borrowing history, unpaid fine status, printable ID cards, and No-Dues PDF.',
    summaryHi:
      'Students, Faculty, Researchers aur Staff ke Library Cards yahan manage hote hain. Har member ka Card No., active loans, fine record, Print ID Card aur No-Dues PDF yahan milta hai.',
    summaryHindi:
      'छात्रों, शिक्षकों, शोधकर्ताओं और स्टाफ के लाइब्रेरी कार्ड यहाँ प्रबंधित होते हैं। हर सदस्य का Card No., सक्रिय लोन, जुर्माना रिकॉर्ड, Print ID Card और No-Dues PDF प्रमाणपत्र यहाँ उपलब्ध रहता है।',
    stepsEn: [
      'Click "Add Member" to enroll a patron with type (Student/Faculty/Staff/Researcher), department, validity date, and card number.',
      'Search by name, card number, or department, filter by All Types / All Status, or click "Export CSV".',
      'Click any member row to open their profile tabs ("Loans", "Fines", "ID Card") plus "Edit", "Renew +1 Yr", "No-Dues PDF", and "Print ID Card".',
      'Click "Issue Book" directly from their profile or use "Suspend" / "Activate" when needed.',
    ],
    stepsHi: [
      '"Add Member" se naya student/faculty add karein, department aur validity set karein - card number MEM-2026-XXX mil jaata hai.',
      'Naam, Card No. ya Department se search karein, All Types / All Status se filter karein, ya "Export CSV" download karein.',
      'Kisi member par click karke unke "Loans", "Fines", "ID Card" tabs dekhein, aur "Edit", "Renew +1 Yr", "No-Dues PDF" ya "Print ID Card" use karein.',
      'Yahin se seedha "Issue Book" karein ya rule todne par "Suspend" / "Activate" button use karein.',
    ],
    stepsHindi: [
      '"Add Member" से नया छात्र/शिक्षक जोड़ें, विभाग और वैधता तिथि सेट करें — कार्ड नंबर MEM-2026-XXX अपने आप बन जाता है।',
      'नाम, कार्ड नंबर या विभाग से खोजें, All Types / All Status से फ़िल्टर करें या "Export CSV" डाउनलोड करें।',
      'किसी भी सदस्य पर क्लिक करके उनके "Loans", "Fines", "ID Card" टैब देखें, और "Edit", "Renew +1 Yr", "No-Dues PDF" या "Print ID Card" उपयोग करें।',
      'प्रोफ़ाइल से ही सीधे "Issue Book" करें या आवश्यकता होने पर "Suspend" / "Activate" बटन का उपयोग करें।',
    ],
    previewKind: 'members',
  },
  {
    id: 'fines',
    order: 8,
    title: 'Fines & Payments',
    section: 'MEMBERS & OPERATIONS',
    accent: '#ea580c',
    keyButtons: ['Add Penalty', 'Collect', 'UPI QR', 'Waive', 'Receipt'],
    nextStepId: 'acquisitions',
    nextStepLabel: 'Acquisitions & POs',
    summaryEn:
      'Tracks all overdue, damage, lost-book, and manual penalties. Collect payments via Cash/UPI/Card with printable receipts, waive fines with reason, or export the financial ledger.',
    summaryHi:
      'Late return, damage ya book loss par lagne wale saare fines ka hisaab yahan rehta hai. Cash/UPI/Card se payment collect karein, receipt print karein ya fine waive karein.',
    summaryHindi:
      'देर से किताब लौटाने, नुकसान होने या किताब खोने पर लगने वाले सभी जुर्माने का पूरा लेखा-जोखा यहाँ रहता है। Cash/UPI/Card से भुगतान प्राप्त करें, रसीद प्रिंट करें या जुर्माना माफ़ (Waive) करें।',
    stepsEn: [
      'Switch between "All", "Unpaid", "Paid", and "Waived" tabs or search by member card/name.',
      'Click "Collect" on any unpaid fine, choose payment mode (Cash, UPI, Card), and confirm payment.',
      'Click "Receipt" on paid records to view/print the receipt, or "Waive" to forgive a penalty with notes.',
      'Use "Add Penalty" for miscellaneous fees (lost card, damage) and "Export CSV" for accounting.',
    ],
    stepsHi: [
      '"All", "Unpaid", "Paid" aur "Waived" tabs se fines filter karein ya member name/card se search karein.',
      'Kisi unpaid fine par "Collect" click karke Cash, UPI ya Card payment mode chunein aur payment save karein.',
      'Paid entry par "Receipt" button se raseed dekhein/print karein, ya authority approval par "Waive" se fine maaf karein.',
      'Extra charges ke liye "Add Penalty" aur accounts report ke liye "Export CSV" use karein.',
    ],
    stepsHindi: [
      '"All", "Unpaid", "Paid" और "Waived" टैब से जुर्माने फ़िल्टर करें या सदस्य के नाम/कार्ड से खोजें।',
      'किसी बकाया (Unpaid) एंट्री पर "Collect" क्लिक करके Cash, UPI या Card भुगतान मोड चुनें और रसीद जनरेट करें।',
      'भुगतान हो चुकी एंट्री पर "Receipt" बटन से प्रिंट करने योग्य रसीद दें, या अनुमोदन मिलने पर "Waive" से जुर्माना माफ़ करें।',
      'अतिरिक्त शुल्क (जैसे कार्ड खोना) जोड़ने के लिए "Add Penalty" और अकाउंट्स मिलान के लिए "Export CSV" उपयोग करें।',
    ],
    previewKind: 'fines',
  },
  {
    id: 'acquisitions',
    order: 9,
    title: 'Acquisitions & Purchase Orders',
    section: 'MEMBERS & OPERATIONS',
    accent: '#4f46e5',
    keyButtons: ['New Purchase Order', 'Add Vendor', 'Approve', 'Receive & Catalog'],
    nextStepId: 'requests',
    nextStepLabel: 'ILL & Book Requests',
    summaryEn:
      'End-to-end book procurement: register book suppliers/vendors, create Purchase Orders (PO-2026-XXX), track delivery status, and auto-import received books into the Catalog.',
    summaryHi:
      'Nayi books kharidne ka poora process yahan hota hai: Vendors register karein, Purchase Orders (PO) banayein, aur order receive hote hi 1-click mein books ko Catalog mein daalein.',
    summaryHindi:
      'नई किताबें खरीदने की पूरी प्रक्रिया यहाँ होती है: पुस्तक विक्रेताओं (Vendors) को पंजीकृत करें, Purchase Orders (PO) बनाएँ, और डिलीवरी मिलते ही 1-क्लिक में किताबों को Catalog में जोड़ें।',
    stepsEn: [
      'Switch to the "Approved Vendors" tab (or click "Add Vendor") to save publisher/distributor details and discounts.',
      'Click "New Purchase Order", pick a vendor, and enter book title, quantity, and unit price.',
      'Use "Approve" and "Mark Ordered" as the order progresses with the supplier.',
      'When shipment arrives, click "Receive & Catalog" to automatically create Book records & Accession copies in Catalog.',
    ],
    stepsHi: [
      '"Approved Vendors" tab mein ya "Add Vendor" button se books suppliers aur publishers ki details save karein.',
      '"New Purchase Order" click karke vendor chunein aur kharidi jaane wali books ki quantity + unit price add karein.',
      'Order process ke hisaab se "Approve" aur "Mark Ordered" buttons use karein.',
      'Delivery aane par "Receive & Catalog" dabate hi PO ki books aur copies apne aap Catalog mein add ho jaati hain.',
    ],
    stepsHindi: [
      '"Approved Vendors" टैब या "Add Vendor" बटन से प्रकाशकों और पुस्तक विक्रेताओं का विवरण व छूट प्रतिशत सेव करें।',
      '"New Purchase Order" पर क्लिक करके विक्रेता चुनें और किताब का शीर्षक, मात्रा तथा प्रति-इकाई मूल्य भरें।',
      'प्रक्रिया के अनुसार ऑर्डर को "Approve" और "Mark Ordered" मार्क करें।',
      'किताबें प्राप्त होने पर "Receive & Catalog" दबाएँ — सभी किताबें और उनकी एक्सेशन कॉपियां अपने आप Catalog में जुड़ जाएँगी।',
    ],
    previewKind: 'acquisitions',
  },
  {
    id: 'requests',
    order: 10,
    title: 'ILL & Book Requests',
    section: 'MEMBERS & OPERATIONS',
    accent: '#0284c7',
    keyButtons: ['New Book / ILL Request', 'Approve -> PO', 'Mark Borrowed', 'Fulfill'],
    nextStepId: 'serials',
    nextStepLabel: 'Serials & Journals',
    summaryEn:
      'Captures faculty/student book purchase suggestions and Inter-Library Loan (ILL) borrowings from partner libraries, with one-click conversion of approved requests into a Purchase Order.',
    summaryHi:
      'Students ya Faculty jo nayi books mangwana chahte hain ya doosri library se Inter-Library Loan (ILL) chahiye, unki requests yahan manage hoti hain.',
    summaryHindi:
      'छात्रों या शिक्षकों द्वारा मँगवाई गई नई किताबों के सुझाव और सहयोगी पुस्तकालयों से Inter-Library Loan (ILL) उधार अनुरोध यहाँ प्रबंधित होते हैं।',
    stepsEn: [
      'Click "New Book / ILL Request" to log a member purchase suggestion or Inter-Library Loan title.',
      'Switch tabs between "All", "Purchase Suggestions", and "Inter-Library Loans (ILL)" to review pending items.',
      'Click "Approve -> PO" on purchase suggestions to convert them directly into an Acquisitions Purchase Order.',
      'For ILL borrowings, click "Mark Borrowed" when received and "Fulfill" when handed to the patron (or "Decline" / "Export CSV").',
    ],
    stepsHi: [
      '"New Book / ILL Request" se member ki mangwayi book ya ILL request darj karein.',
      '"All", "Purchase Suggestions" aur "Inter-Library Loans (ILL)" tabs se requests filter karein.',
      'Approved book ko kharidne ke liye seedha "Approve -> PO" click karein - Acquisitions mein PO ban jaayega.',
      'ILL books aane par "Mark Borrowed" aur member ko dene par "Fulfill" click karein ("Decline" aur "Export CSV" bhi available hai).',
    ],
    stepsHindi: [
      '"New Book / ILL Request" से सदस्य द्वारा सुझाई गई नई किताब या इंटर-लाइब्रेरी लोन अनुरोध दर्ज करें।',
      '"All", "Purchase Suggestions" और "Inter-Library Loans (ILL)" टैब से लंबित अनुरोधों की समीक्षा करें।',
      'स्वीकृत किताब को खरीदने के लिए सीधे "Approve -> PO" क्लिक करें — Acquisitions में अपने आप Purchase Order बन जाएगा।',
      'ILL किताब मिलने पर "Mark Borrowed" और सदस्य को सौंपने पर "Fulfill" क्लिक करें ("Decline" व "Export CSV" भी उपलब्ध हैं)।',
    ],
    previewKind: 'requests',
  },
  {
    id: 'serials',
    order: 11,
    title: 'Serials & Journals',
    section: 'MEMBERS & OPERATIONS',
    accent: '#d97706',
    keyButtons: ['Add Subscription', 'Check-In', 'Log', 'Renew'],
    nextStepId: 'digital',
    nextStepLabel: 'Digital E-Library',
    summaryEn:
      'Manages recurring newspapers, academic journals, and magazine subscriptions (ISSN, frequency, renewal dates). Log incoming issues with Check-In and renew expiring subscriptions.',
    summaryHi:
      'Library mein aane wale journals, magazines aur newspapers ki subscriptions yahan track hoti hain. Naya issue aane par Check-In karein aur expire hone se pehle Renew karein.',
    summaryHindi:
      'लाइब्रेरी में आने वाले जर्नल्स, मैगजीन और समाचार-पत्रों की वार्षिक सदस्यता यहाँ ट्रैक होती है। नया अंक आते ही Check-In करें और समाप्त होने से पहले Renew करें।',
    stepsEn: [
      'Click "Add Subscription" to register a journal with ISSN, publisher, frequency (Weekly/Monthly/Quarterly), and cost.',
      'When a new issue arrives, click "Check-In" and enter Volume/Issue details.',
      'Click "Log" on any journal row to inspect previously checked-in issue history.',
      'Click "Renew" on expiring subscriptions to extend the subscription end date by one full year.',
    ],
    stepsHi: [
      '"Add Subscription" se naye journal ka ISSN, publisher, frequency aur yearly fee add karein.',
      'Naya issue aate hi "Check-In" click karke Volume/Issue number update karein.',
      'Purane issues ka record dekhne ke liye "Log" button par click karein.',
      'Expire hone wale journals par "Renew" button dabakar subscription ko 1 saal ke liye aage badhayein.',
    ],
    stepsHindi: [
      '"Add Subscription" से नए जर्नल का ISSN, प्रकाशक, आवृत्ति (साप्ताहिक/मासिक/त्रैमासिक) और वार्षिक शुल्क जोड़ें।',
      'नया अंक आते ही "Check-In" पर क्लिक करके वॉल्यूम/इश्यू विवरण अपडेट करें।',
      'पुराने प्राप्त अंकों का इतिहास देखने के लिए "Log" बटन पर क्लिक करें।',
      'समाप्त होने वाले जर्नल्स पर "Renew" बटन दबाकर सदस्यता को पूरे एक वर्ष के लिए आगे बढ़ाएँ।',
    ],
    previewKind: 'serials',
  },
  {
    id: 'digital',
    order: 12,
    title: 'Digital E-Library',
    section: 'INVENTORY & GOVERNANCE',
    accent: '#0d9488',
    keyButtons: ["Upload E-Resource", "Open Reader"],
    nextStepId: 'binding',
    nextStepLabel: 'Binding & Repair',
    summaryEn: "Central repository for e-books, PDFs, theses, research datasets, and recorded lectures. Stores resource URLs and recorded access counts; license-seat enforcement is not configured.",
    summaryHi: "E-Books, PDFs, Research Papers aur Video Lectures ka digital portal. Har resource ka URL aur recorded access count yahan rehta hai; license-seat enforcement configure nahi hai.",
    summaryHindi:
      'PDF ई-बुक्स, EPUB, रिसर्च पेपर्स, वीडियो कोर्सेस और ऑडियोबुक्स का डिजिटल पोर्टल। यहाँ saved resource URL और database में recorded access count दिखते हैं; license-seat enforcement configured नहीं है।',
    stepsEn: ["Click \"Upload E-Resource\" to catalog an e-book, PDF journal, dataset, or video lecture with URL/access details.", "Filter saved resources by search query and the available format/access controls.", "Click \"Open Reader\" on a saved resource to open its URL; recorded access is stored in the database.", "Track total digital views inside Dashboard and Reports & Analytics."],
    stepsHi: ["\"Upload E-Resource\" se koi bhi e-Book, PDF, Dataset ya Video lecture link ke saath add karein.", "Search aur available format/access controls se saved resources dhundhein.", "Kisi resource ko padhne ya test karne ke liye \"Open Reader\" par click karein - saved URL khulega aur access database mein record hoga.", "Digital usage ke analytics Reports & Analytics section mein dekh sakte hain."],
    stepsHindi: [
      '"Upload E-Resource" से नई ई-बुक, EPUB, रिसर्च पेपर, वीडियो कोर्स या ऑडियोबुक का वास्तविक Resource URL और metadata जोड़ें।',
      'सर्च बार या फ़ॉर्मेट ड्रॉपडाउन (PDF E-Book, EPUB, Research Paper, Video Course, Audiobook) से सामग्री फ़िल्टर करें।',
      'किसी संसाधन को पढ़ने या जाँचने के लिए "Open Reader" पर क्लिक करें — सहेजा हुआ Resource URL खुलेगा और सफल database action पर access count दर्ज होगा।',
      'डिजिटल उपयोग के आँकड़े Reports & Analytics सेक्शन में देखें (और यही सामग्री Student OPAC में भी दिखती है)।',
    ],
    previewKind: 'digital',
  },
  {
    id: 'binding',
    order: 13,
    title: 'Binding & Repair',
    section: 'INVENTORY & GOVERNANCE',
    accent: '#e11d48',
    keyButtons: ['Log Repair Ticket', 'Dispatch', 'Restore Shelf', 'Export CSV'],
    nextStepId: 'audit',
    nextStepLabel: 'Stock Audit & Weeding',
    summaryEn:
      'Tracks torn, damaged, or loose-spine books sent for in-house repair or external bindery. Automatically locks copies during repair and restores them to Available once completed.',
    summaryHi:
      'Phati hui ya damaged books ko repair ya binding ke liye bhejne ka register. Repair complete hote hi book copy apne aap wapas "Available" ho jaati hai.',
    summaryHindi:
      'फटी हुई या क्षतिग्रस्त किताबों को मरम्मत या बाइंडिंग के लिए भेजने का रजिस्टर। मरम्मत के दौरान कॉपी लॉक रहती है और वापस आते ही अपने आप "Available" हो जाती है।',
    stepsEn: [
      'Click "Log Repair Ticket", select a book copy, describe damage, and assign bindery vendor + cost.',
      'Click "Dispatch" to mark the damaged book as sent to the bindery vendor.',
      'Once repaired and returned, click "Restore Shelf" - copy condition resets to Good and status to Available.',
      'Use the trash/Weed action for unrecoverable copies or click "Export CSV" for bindery billing records.',
    ],
    stepsHi: [
      '"Log Repair Ticket" se damaged copy select karein, damage type aur binding cost daalein.',
      'Book ko binder ke paas bhejne ke liye "Dispatch" par click karein.',
      'Repair hokar wapas aane par "Restore Shelf" click karte hi copy wapas Good condition aur Available status mein aa jaati hai.',
      'Kharab copy ko retire karne ke liye delete/Weed button ya record ke liye "Export CSV" use karein.',
    ],
    stepsHindi: [
      '"Log Repair Ticket" पर क्लिक करके क्षतिग्रस्त कॉपी चुनें, नुकसान का प्रकार और अनुमानित बाइंडिंग लागत दर्ज करें।',
      'किताब को बाइंडर के पास भेजने के लिए "Dispatch" पर क्लिक करें।',
      'मरम्मत होकर वापस आने पर "Restore Shelf" क्लिक करें — कॉपी की स्थिति Good और स्टेटस फिर से Available हो जाएगा।',
      'जो किताब ठीक न हो सके उसे Weed/डिलीट करें या बिलिंग रिकॉर्ड के लिए "Export CSV" डाउनलोड करें।',
    ],
    previewKind: 'binding',
  },
  {
    id: 'audit',
    order: 14,
    title: 'Stock Audit & Weeding',
    section: 'INVENTORY & GOVERNANCE',
    accent: '#6366f1',
    keyButtons: ['Start Audit Session', 'Camera Scan', 'Verify Scanned Copy', 'Finalize Audit'],
    nextStepId: 'reading-room',
    nextStepLabel: 'Reading Room & Seats',
    summaryEn:
      'Annual or rack-wise physical shelf verification tool. Staff scan/check each copy against catalog records as Verified, Missing, or Damaged and finalize discrepancy audit reports.',
    summaryHi:
      'Har saal ya kisi ek Rack ki physical checking (Stock Verification) yahan hoti hai. Har copy ko Verified, Missing ya Damaged mark karke final audit report banti hai.',
    summaryHindi:
      'वार्षिक या किसी एक रैक की भौतिक जांच (Stock Verification) यहाँ होती है। हर कॉपी को Verified, Missing या Damaged चिह्नित करके अंतिम ऑडिट रिपोर्ट तैयार की जाती है।',
    stepsEn: [
      'Click "Start Audit Session" (or launch from Racks & Shelves Inspect) to create a verification session.',
      'Enter or scan an accession barcode ("Camera Scan") and click "Verify Scanned Copy", or mark items in the table.',
      'Click "Verified", "Missing", or "Damaged" per row and watch live totals update in the session bar.',
      'Click "Finalize Audit" when complete and use "Export CSV" to download the discrepancy report.',
    ],
    stepsHi: [
      '"Start Audit Session" click karke poori library ya kisi ek Rack/Shelf ka verification session shuru karein.',
      'Accession No. type ya "Camera Scan" karke "Verify Scanned Copy" dabayein, ya table se har copy ko check karein.',
      'Table row buttons se har copy ko "Verified", "Missing" ya "Damaged" mark karein aur live count dekhein.',
      'Sab check hone ke baad "Finalize Audit" par click karein aur "Export CSV" se report save karein.',
    ],
    stepsHindi: [
      '"Start Audit Session" पर क्लिक करके पूरी लाइब्रेरी या किसी एक रैक/शेल्फ का सत्यापन सत्र शुरू करें।',
      'एक्सेशन नंबर टाइप करें या "Camera Scan" करके "Verify Scanned Copy" दबाएँ, या तालिका में प्रत्येक कॉपी जाँचें।',
      'तालिका के बटन से हर कॉपी को "Verified", "Missing" या "Damaged" मार्क करें और लाइव गिनती देखें।',
      'जांच पूरी होने के बाद "Finalize Audit" पर क्लिक करें और "Export CSV" से विसंगति रिपोर्ट डाउनलोड करें।',
    ],
    previewKind: 'audit',
  },
  {
    id: 'reading-room',
    order: 15,
    title: 'Reading Room & Seats',
    section: 'INVENTORY & GOVERNANCE',
    accent: '#0ea5e9',
    keyButtons: ['Check-In', 'Check-Out', 'Power Outlet Only', 'Mark Ready'],
    nextStepId: 'reports',
    nextStepLabel: 'Reports & Analytics',
    summaryEn:
      'Live occupancy board for Silent Study, Reference Hall, and Digital Cubicle zones. Tracks power-outlet seats, member check-in/out times, and seat maintenance locks.',
    summaryHi:
      'Library ke Reading Hall ki seats (Silent Study, Reference Hall, Digital Cubicle) ka live status. Kaunsi seat khali hai, kisme charging point hai, aur kaun baitha hai yahan dikhta hai.',
    summaryHindi:
      'रीडिंग हॉल की सीटों (Silent Study, Reference Hall, Digital Cubicle) की लाइव स्थिति। कौनसी सीट खाली है, किसमें चार्जिंग पॉइंट है और कौन बैठा है, सब यहाँ दिखता है।',
    stepsEn: [
      'Monitor zone occupancy bars (Silent Study, Reference Hall, Digital Cubicle) at the top.',
      'Filter by Zone or click "Power Outlet Only" for students carrying laptops.',
      'Click "Check-In" on any Available seat and assign a registered member.',
      'Click "Check-Out" when the member leaves, or toggle the wrench icon to set Maintenance / "Mark Ready".',
    ],
    stepsHi: [
      'Top progress cards se teeno zones ki seat occupancy dekhein.',
      'Laptop wale students ke liye "Power Outlet Only" filter button on karein.',
      'Kisi khali seat par "Check-In" dabakar member ko seat assign karein.',
      'Member ke jaane par "Check-Out" karein, ya repair seat ko wapas chalu karne ke liye "Mark Ready" dabayein.',
    ],
    stepsHindi: [
      'ऊपर दिए गए तीनों ज़ोन प्रोग्रेस कार्ड से Silent Study, Reference Hall और Digital Cubicle की लाइव उपलब्धता देखें।',
      'लैपटॉप वाले छात्रों के लिए "Power Outlet Only" फ़िल्टर बटन चालू करें।',
      'किसी भी खाली सीट पर "Check-In" दबाकर सदस्य को सीट आवंटित करें।',
      'सदस्य के जाने पर "Check-Out" करें, या मरम्मत वाली सीट को पुनः चालू करने के लिए "Mark Ready" दबाएँ।',
    ],
    previewKind: 'reading-room',
  },
  {
    id: 'reports',
    order: 16,
    title: 'Reports & Analytics',
    section: 'INVENTORY & GOVERNANCE',
    accent: '#ef4444',
    keyButtons: ['Export CSV', 'Print Report', 'Activity Log', 'By Copies Count', 'By Asset Value (Rs.)'],
    nextStepId: 'settings',
    nextStepLabel: 'Library Settings',
    summaryEn:
      'Management intelligence dashboard featuring collection valuation, circulation rate, fine recovery, category pie charts, overdue/inventory/fines/spend tabs, persistent staff Activity Log, and CSV/print reports.',
    summaryHi:
      'Management aur Principal ke liye charts aur reports: total valuation, circulation %, fine recovery, Visual Charts & Pie Reports, Overdue/Inventory/Fines/Spend/Activity Log tabs aur CSV/Print export.',
    summaryHindi:
      'प्रबंधन और प्रिंसिपल के लिए संपूर्ण रिपोर्ट व चार्ट: कुल संग्रह मूल्य, सर्कुलेशन %, फाइन रिकवरी, Visual Charts & Pie Reports, Overdue/Inventory/Fines/Spend टैब, स्थायी Staff Activity Log और CSV/प्रिंट रिपोर्ट।',
    stepsEn: [
      'Review the 6 executive KPI cards (Collection Value, Circulation Rate, Fine Recovery, Overdue Exposure, Procurement + Serials, E-Library & Seats).',
      'On "Visual Charts & Pie Reports", toggle "By Copies Count" vs "By Asset Value (Rs.)" to compare subject distribution and financial charts.',
      'Switch tabs across "Overdue", "Inventory", "Fines", "Circulation", "Members", "Spend", and "Activity Log" to audit staff operations.',
      'Click "Print Report" or "Export CSV" at top-right to print or download the active report or Activity Log.',
    ],
    stepsHi: [
      'Executive KPI strip se library ki total valuation, circulation %, fine recovery aur overdue exposure dekhein.',
      '"Visual Charts & Pie Reports" tab mein "By Copies Count" aur "By Asset Value (Rs.)" toggle karke category aur budget charts dekhein.',
      'Detailed tables aur staff history ke liye "Overdue", "Inventory", "Fines", "Circulation", "Members", "Spend" aur "Activity Log" tabs switch karein.',
      'Top-right mein "Print Report" ya "Export CSV" button se active report ya Activity Log download karein.',
    ],
    stepsHindi: [
      'शीर्ष 6 KPI कार्ड से लाइब्रेरी का कुल मूल्यांकन, सर्कुलेशन %, फाइन रिकवरी और ओवरड्यू स्थिति देखें।',
      '"Visual Charts & Pie Reports" टैब में "By Copies Count" और "By Asset Value (Rs.)" बदलकर विषय व बजट चार्ट की तुलना करें।',
      'विस्तृत तालिकाओं और स्टाफ रिकॉर्ड के लिए "Overdue", "Inventory", "Fines", "Circulation", "Members", "Spend" और "Activity Log" टैब खोलें।',
      'ऊपर दाईं ओर "Print Report" या "Export CSV" बटन से सक्रिय रिपोर्ट या Activity Log डाउनलोड करें।',
    ],
    previewKind: 'reports',
  },
  {
    id: 'settings',
    order: 17,
    title: 'Library Settings, Multi-School & DB',
    section: 'INVENTORY & GOVERNANCE',
    accent: '#475569',
    keyButtons: [
      'Save Library Policies',
      'Preview Batch',
      'Run Auto-SMS Now',
      'Transfer Copy Now',
      'Download Full Backup (.json)',
    ],
    nextStepId: 'dashboard',
    nextStepLabel: 'Back to Dashboard',
    summaryEn:
      'Configures School Access Mode (Open Access vs Membership Basis) with authenticated School World Super Admin lock, Student OPAC toggle, Sunday/Holiday calendar, Webhook URL, Full Backup/Restore, and Multi-School Railway DB.',
    summaryHi:
      'Yahan School Access Mode (Open Access vs Membership Basis) authenticated School World Super Admin lock ke saath, Student OPAC toggle, Sunday/Holiday Calendar, Overdue Webhook, Full JSON Backup/Restore aur Multi-School DB set hota hai.',
    summaryHindi:
      'यहाँ School Access Mode (Open Access बनाम Membership Basis) authenticated School World Super Admin lock के साथ, Student OPAC टॉगल, रविवार/अवकाश कैलेंडर, Overdue Webhook, Full JSON बैकअप/रिस्टोर और Multi-School DB सेट होता है।',
    stepsEn: [
      'Choose Open Access (all students/staff) or Membership Basis, toggle "Student OPAC", and click "Confirm & Lock Access Mode" (later changes require "Super Admin Unlock to Change").',
      'Set daily fines, Holiday & Sunday Calendar ("+ Add Holiday"), Webhook URL, and click "Save Library Policies".',
      'Use "Download Full Backup (.json)" or "Restore Backup (.json)" for 1-click full school backup and recovery.',
      'In "Multi-School & Railway DB": click "Download Schema SQL", sync authorized current-school members, open existing School Management with permission, or use "Reload database data".',
    ],
    stepsHi: [
      'Open Access ya Membership Basis chunein, "Student OPAC" on/off karein, aur "Confirm & Lock Access Mode" dabaein (lock ke baad badalne ke liye "Super Admin Unlock to Change" lagega).',
      'Fine rules, Holiday & Sunday Calendar ("+ Add Holiday"), aur Overdue Webhook URL set karke "Save Library Policies" dabaein.',
      'Poore data ka backup lene ya restore karne ke liye "Download Full Backup (.json)" aur "Restore Backup (.json)" use karein.',
      '"Multi-School & Railway DB" tab mein "Download Schema SQL", authorized school management, ya top-right se "Reload database data" use karein.',
    ],
    stepsHindi: [
      'Open Access या Membership Basis चुनें, "Student OPAC" चालू/बंद करें, और "Confirm & Lock Access Mode" दबाएँ (लॉक के बाद बदलाव केवल "Super Admin Unlock to Change" से ही होगा)।',
      'जुर्माना नियम, Holiday & Sunday Calendar ("+ Add Holiday") और Overdue Webhook URL सेट करके "Save Library Policies" दबाएँ।',
      'पूरे डेटा का बैकअप लेने या वापस रिस्टोर करने के लिए "Download Full Backup (.json)" और "Restore Backup (.json)" उपयोग करें।',
      '"Multi-School & Railway DB" टैब में "Download Schema SQL", अधिकृत school management खोलें या ऊपर से "Reload database data" उपयोग करें।',
    ],
    previewKind: 'settings',
  },
];

// Instructional headings/colours are presentation, never stored business data.
export function getGuidePreview(data: any = {}) {
  const list = (key: string): any[] => Array.isArray(data?.[key]) ? data[key] : [];
  const books = list('books'), members = list('members'), loans = list('circulations');
  const fines = list('fines'), holds = list('reservations'), orders = list('purchaseOrders');
  const shelves = list('shelves'), seats = list('seats'), serials = list('serials');
  const currentDate = typeof data?.currentDate === 'string' ? data.currentDate : '';
  const copies = books.flatMap((book: any) => (book.copies || []).map((copy: any) => ({ ...copy, bookTitle: book.title })));
  const active = loans.filter((loan: any) => ['Issued', 'Overdue'].includes(loan.status));
  const overdue = active.filter((loan: any) => currentDate && loan.dueDate < currentDate);
  const unpaid = fines.filter((fine: any) => fine.status === 'Unpaid').reduce((sum: number, fine: any) => sum + Number(fine.amount || 0), 0);
  const paid = fines.filter((fine: any) => fine.status === 'Paid').reduce((sum: number, fine: any) => sum + Number(fine.amount || 0), 0);
  const money = (value: number | null) => value==null?'—':new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value);
  const memberName = (id: any) => members.find((member: any) => member.id === id)?.name || '—';
  const bookTitle = (id: any) => books.find((book: any) => book.id === id)?.title || '—';
  const row = (title: any, detail: any, status: any) => ({ title: String(title || '—'), detail: String(detail ?? '—'), status: String(status ?? '—') });
  const rows: Record<string, Array<{title: string; detail: string; status: string}>> = {
    catalog: books.map((b: any) => row(b.title, b.isbn, `${b.copies?.length || 0} copies`)),
    circulation: loans.map((l: any) => row(`${l.loanNo} · ${memberName(l.memberId)}`, bookTitle(l.bookId), l.status)),
    reservations: holds.map((h: any) => row(`${h.holdNo} · ${bookTitle(h.bookId)}`, memberName(h.memberId), h.status)),
    members: members.map((m: any) => row(`${m.cardNo} · ${m.name}`, m.department, m.status)),
    fines: fines.map((f: any) => row(`${f.fineNo} · ${memberName(f.memberId)}`, money(Number(f.amount || 0)), f.status)),
    acquisitions: orders.map((o: any) => row(`${o.poNumber} · ${o.bookTitle}`, list('vendors').find((v: any) => v.id === o.vendorId)?.name, o.status)),
    requests: list('bookRequests').map((r: any) => row(`${r.requestNo} · ${r.title}`, r.requestType, r.status)),
    serials: serials.map((r: any) => row(r.title, r.issn, r.status)),
    digital: list('digitalResources').map((r: any) => row(r.title, r.format, r.accessUrl ? 'URL saved' : 'No resource URL')),
    binding: list('maintenanceTickets').map((r: any) => row(`${r.ticketNo} · ${bookTitle(r.bookId)}`, r.issueType, r.status)),
    audit: list('auditSessions').map((r: any) => row(`${r.auditCode} · ${r.title}`, r.section, r.status)),
    'rfid-hub': [...new Map([...list('activityLogs'),...list('gateLogs')].map((event: any) => [event.id, event])).values()].map((event:any) => row(event.tagUid || event.rfidUid || event.accessionNo || '—', event.gateName || event.source || event.action || event.timestamp || '—', event.verdict || event.action || '—')),
    footfall: list('footfallLogs').slice(0,4).map((v:any)=>row(v.visitorName,v.visitorCode,v.status)),
    settings: data?.settings ? [row('Library Name', data.settings.libraryName, 'Saved'), row('Daily Fine Rate', money(Number(data.settings.dailyFineRate || 0)), 'Saved'), ...Object.entries(data.settings.policies || {}).map(([name, rule]: [string, any]) => row(name, `${rule.loanDays} loan days · ${rule.maxBooks} books`, 'Saved'))] : [],
  };
  const racks = list('racks').map((r: any, i: number) => {
    const rackShelves = shelves.filter((s: any) => s.rackId === r.id);
    const stock = copies.filter((c: any) => rackShelves.some((s: any) => s.shelfCode === c.rackLocation)).length;
    const capacity = rackShelves.reduce((sum: number, s: any) => sum + Number(s.capacity || 0), 0);
    return { code: `${r.rackCode} · ${r.rackName}`, pct: capacity ? Math.min(100, stock / capacity * 100) : 0, books: `${stock}/${capacity} books`, color: ['#0891b2', '#2563eb', '#ea580c', '#16a34a'][i % 4] };
  });
  const monthKeys = Array.from(new Set(loans.map((l: any) => String(l.issueDate || '').slice(0, 7)).filter((month: string) => /^\d{4}-\d{2}$/.test(month)))).sort().slice(-6);
  const months = monthKeys.map((month: string) => ({ month, count: loans.filter((l: any) => String(l.issueDate || '').startsWith(month)).length }));
  const maxMonth = Math.max(1, ...months.map(m => m.count));
  const readyHolds = holds.filter((h: any) => h.status === 'Ready').length;
  const pendingPOs = orders.filter((o: any) => !['Received', 'Cancelled'].includes(o.status)).length;
  const expiringSerials = serials.filter((s: any) => currentDate && s.endDate >= currentDate && (Date.parse(s.endDate) - Date.parse(currentDate)) / 86400000 <= 30).length;
  const kpis = [
    { l: 'STOCK', v: String(copies.length), c: '#2563eb' },
    { l: 'AVAILABLE', v: String(copies.filter((c: any) => c.status === 'Available').length), c: '#16a34a' },
    { l: 'ISSUED', v: String(active.length), c: '#db2777' },
    { l: 'OVERDUE', v: String(overdue.length), c: '#ef4444' },
    { l: 'FINES', v: money(unpaid), c: '#ea580c' },
    { l: 'MEMBERS', v: String(members.filter((m: any) => m.status === 'Active').length), c: '#9333ea' },
  ];
  return { libraryName: data?.settings?.libraryName || 'Library', kpis, rows, racks, seats: seats.slice(0, 8), months, maxMonth, readyHolds, pendingPOs, expiringSerials,
    collectionValue: money(totalBookValuation(books)),
    recovery: paid + unpaid ? `${(paid / (paid + unpaid) * 100).toFixed(1)}%` : '—' };
}

function pdfSafeText(str: string): string {
  return str
    .replace(/₹/g, 'Rs.')
    .replace(/[—–]/g, '-')
    .replace(/·/g, '|')
    .replace(/→/g, '->');
}


// Keep database text inside the ZIP's existing fixed-size PDF regions.
function pdfFitText(doc: jsPDF, value: string, width: number): string {
  const text = pdfSafeText(value).replace(/[\r\n]+/g, ' ');
  if (doc.getTextWidth(text) <= width) return text;
  let low = 0, high = text.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (doc.getTextWidth(text.slice(0, mid) + '...') <= width) low = mid;
    else high = mid - 1;
  }
  return text.slice(0, low) + '...';
}

function drawPdfScreenMockup(doc: jsPDF, guide: ModuleGuideItem, x: number, y: number, w: number, h: number, data: any) {
  const preview = getGuidePreview(data);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(x, y, w, h, 2, 2, 'FD');

  doc.setFillColor(255, 255, 255);
  doc.rect(x + 0.5, y + 0.5, w - 1, 7, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.line(x, y + 7.5, x + w, y + 7.5);

  doc.setFillColor(239, 68, 68);
  doc.circle(x + 3.5, y + 4, 0.9, 'F');
  doc.setFillColor(245, 158, 11);
  doc.circle(x + 6.5, y + 4, 0.9, 'F');
  doc.setFillColor(22, 163, 74);
  doc.circle(x + 9.5, y + 4, 0.9, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(15, 23, 42);
  doc.text(pdfFitText(doc, `${preview.libraryName} | ${guide.title}`, w - 15), x + 13, y + 4.9);

  const sideW = 16;
  doc.setFillColor(255, 255, 255);
  doc.rect(x + 0.5, y + 8, sideW, h - 8.5, 'F');
  doc.line(x + sideW, y + 7.5, x + sideW, y + h);

  for (let i = 0; i < 5; i++) {
    const iy = y + 11 + i * 5.2;
    if (i === 1) {
      doc.setFillColor(238, 242, 255);
      doc.roundedRect(x + 1.8, iy - 2.3, sideW - 3.6, 3.8, 0.8, 0.8, 'F');
      doc.setFillColor(30, 41, 120);
    } else {
      doc.setFillColor(148, 163, 184);
    }
    doc.roundedRect(x + 3, iy - 0.8, sideW - 6, 1.4, 0.4, 0.4, 'F');
  }

  const cx = x + sideW + 3;
  const cw = w - sideW - 6;
  const cy = y + 10.5;

  doc.setFillColor(30, 41, 120);
  doc.roundedRect(cx + cw - 19, cy - 0.5, 19, 4.5, 1, 1, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5);
  doc.setTextColor(255, 255, 255);
  doc.text(pdfSafeText(guide.keyButtons[0].slice(0, 14)), cx + cw - 17.5, cy + 2.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(15, 23, 42);
  doc.text(pdfSafeText(guide.title.slice(0, 22)), cx, cy + 2.6);

  if (guide.previewKind === 'dashboard') {
    const colors: [number, number, number][] = [
      [37, 99, 235],
      [22, 163, 74],
      [219, 39, 119],
      [239, 68, 68],
      [234, 88, 12],
      [147, 51, 234],
    ];
    const bw = (cw - 4) / 3;
    for (let i = 0; i < 6; i++) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const bx = cx + col * (bw + 2);
      const by = cy + 6.5 + row * 10.5;
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(bx, by, bw, 8.8, 1, 1, 'FD');
      doc.setFillColor(...colors[i]);
      doc.setTextColor(...colors[i]);
      doc.setFontSize(4);
      doc.text(preview.kpis[i].l, bx + 1, by + 2.5);
      doc.setFontSize(6);
      doc.text(pdfFitText(doc, preview.kpis[i].v, bw - 2), bx + 1, by + 6.7);
    }
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(cx, cy + 28.5, cw, 5.5, 1, 1, 'FD');
    doc.setFontSize(5);
    doc.setTextColor(51, 65, 85);
    doc.text(`Ready Holds: ${preview.readyHolds} | Pending POs: ${preview.pendingPOs} | Expiring: ${preview.expiringSerials}`, cx + 2, cy + 32.1);
  } else if (guide.previewKind === 'racks') {
    const rw = (cw - 2) / 2;
    if (!preview.racks.length) { doc.setTextColor(100, 116, 139); doc.text('No saved racks', cx + 2, cy + 16); }
    for (let i = 0; i < Math.min(4, preview.racks.length); i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const rx = cx + col * (rw + 2);
      const ry = cy + 6.5 + row * 13.5;
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(rx, ry, rw, 11.5, 1, 1, 'FD');
      doc.setFontSize(5.5);
      doc.setTextColor(15, 23, 42);
      doc.text(pdfFitText(doc, preview.racks[i].code, rw - 4), rx + 2, ry + 4.2);
      doc.setFillColor(226, 232, 240);
      doc.roundedRect(rx + 2, ry + 7.2, rw - 4, 2, 0.5, 0.5, 'F');
      doc.setFillColor(8, 145, 178);
      doc.roundedRect(rx + 2, ry + 7.2, (rw - 4) * preview.racks[i].pct / 100, 2, 0.5, 0.5, 'F');
    }
  } else if (guide.previewKind === 'reading-room') {
    const sw = (cw - 6) / 4;
    if (!preview.seats.length) { doc.setTextColor(100, 116, 139); doc.text('No saved seats', cx + 2, cy + 16); }
    for (let i = 0; i < preview.seats.length; i++) {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const sx = cx + col * (sw + 2);
      const sy = cy + 7 + row * 12.5;
      const occ = ['Occupied', 'Reserved'].includes(preview.seats[i].status);
      if (occ) doc.setFillColor(238, 242, 255);
      else doc.setFillColor(240, 253, 244);
      doc.setDrawColor(occ ? 199 : 187, occ ? 210 : 247, occ ? 254 : 208);
      doc.roundedRect(sx, sy, sw, 10, 1, 1, 'FD');
      doc.setFontSize(5);
      doc.setTextColor(15, 23, 42);
      doc.text(pdfFitText(doc, preview.seats[i].seatCode, sw - 4), sx + 2.5, sy + 4.1);
      doc.setFontSize(4);
      doc.text(pdfFitText(doc, preview.seats[i].status, sw - 4), sx + 2, sy + 7);
    }
  } else if (guide.previewKind === 'reports') {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(cx, cy + 6.5, cw, 26, 1, 1, 'FD');
    const heights = preview.months.map(m => m.count / preview.maxMonth * 21);
    if (!heights.length) { doc.setTextColor(100, 116, 139); doc.text('No circulation records', cx + 2, cy + 16); }
    for (let i = 0; i < heights.length; i++) {
      doc.setFillColor(i % 2 === 0 ? 30 : 14, i % 2 === 0 ? 41 : 165, i % 2 === 0 ? 120 : 233);
      doc.rect(cx + 4 + i * 8, cy + 30 - heights[i], 5, heights[i], 'F');
    }
  } else {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(cx, cy + 6, cw, 5.2, 1, 1, 'FD');
    doc.setFontSize(5);
    doc.setTextColor(148, 163, 184);
    doc.text('Search records, barcode, member ID...', cx + 2.5, cy + 9.4);

    doc.setFillColor(255, 255, 255);
    doc.roundedRect(cx, cy + 13, cw, 20.5, 1, 1, 'FD');
    doc.setFillColor(248, 250, 252);
    doc.rect(cx + 0.5, cy + 13.5, cw - 1, 4.2, 'F');

    const previewRows = (preview.rows[guide.id] || []).slice(0, 3);
    if (!previewRows.length) {
      doc.setTextColor(100, 116, 139);
      doc.text('No saved records', cx + 2, cy + 23);
    }
    previewRows.forEach((record, r) => {
      const ry = cy + 20.5 + r * 4.8;
      doc.setFontSize(4.5);
      doc.setTextColor(51, 65, 85);
      const title = pdfFitText(doc, record.title, cw * 0.44);
      const detail = pdfFitText(doc, record.detail, cw * 0.23);
      const status = pdfFitText(doc, record.status, cw * 0.24);
      doc.text(title, cx + 2, ry);
      doc.setTextColor(100, 116, 139);
      doc.text(detail, cx + cw * 0.48, ry);
      doc.setTextColor(22, 163, 74);
      doc.text(status, cx + cw * 0.74, ry);
    });
  }
}

function wrapCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function buildHindiCanvasWalkthroughPdf(): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const cw = 1240;
  const ch = 1754;
  const totalPages = 1 + Math.ceil(MODULE_GUIDES.length / 2);
  const fontBase = '"Noto Sans Devanagari", "Kohinoor Devanagari", "Mangal", "Segoe UI", sans-serif';

  const makeCanvas = () => {
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cw, ch);
    return { c, ctx };
  };

  // Cover Page
  {
    const { c, ctx } = makeCanvas();
    const m = 64;
    ctx.fillStyle = '#1e2978';
    ctx.fillRect(0, 0, cw, 200);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 36px ${fontBase}`;
    ctx.fillText('School World ERP — संपूर्ण लाइब्रेरी वॉकथ्रू गाइड (हिंदी)', m, 88);
    ctx.fillStyle = '#dbeafe';
    ctx.font = `21px ${fontBase}`;
    ctx.fillText(`सभी ${MODULE_GUIDES.length} मॉड्यूल की पूरी कार्यप्रणाली व चरण-दर-चरण उपयोग पुस्तिका`, m, 142);

    ctx.fillStyle = '#0f172a';
    ctx.font = `bold 24px ${fontBase}`;
    ctx.fillText('संपूर्ण मॉड्यूल सूची (Quick Index)', m, 260);

    let y = 300;
    MODULE_GUIDES.forEach((mod, idx) => {
      if (idx % 2 === 0) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(m, y - 28, cw - m * 2, 74);
      }
      ctx.fillStyle = '#1e2978';
      ctx.font = `bold 20px ${fontBase}`;
      ctx.fillText(`${mod.order}. ${mod.title}`, m + 14, y);

      ctx.fillStyle = '#334155';
      ctx.font = `17px ${fontBase}`;
      const shortLines = wrapCanvasText(ctx, mod.summaryHindi, cw - m * 2 - 410);
      ctx.fillText(shortLines[0] + (shortLines.length > 1 ? '...' : ''), m + 390, y);

      ctx.fillStyle = '#64748b';
      ctx.font = `15px ${fontBase}`;
      ctx.fillText(`मुख्य बटन: ${mod.keyButtons.slice(0, 3).join(' | ')}`, m + 390, y + 27);
      y += 78;
    });

    ctx.fillStyle = '#64748b';
    ctx.font = `17px ${fontBase}`;
    ctx.fillText(`पृष्ठ 1 / ${totalPages} | School World Library Management Guide`, m, ch - 42);
    doc.addImage(c.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, pageW, pageH);
  }

  // Module Pages (2 per page)
  for (let i = 0; i < MODULE_GUIDES.length; i += 2) {
    doc.addPage();
    const pageNo = Math.floor(i / 2) + 2;
    const { c, ctx } = makeCanvas();
    const m = 64;

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, cw, 76);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 76);
    ctx.lineTo(cw, 76);
    ctx.stroke();

    ctx.fillStyle = '#1e2978';
    ctx.font = `bold 20px ${fontBase}`;
    ctx.fillText('School World Library ERP — हिंदी उपयोग मार्गदर्शिका', m, 48);
    ctx.fillStyle = '#64748b';
    ctx.font = `18px ${fontBase}`;
    ctx.fillText(`मॉड्यूल ${i + 1}–${Math.min(i + 2, MODULE_GUIDES.length)} / ${MODULE_GUIDES.length}`, cw - m - 210, 48);

    const pair = MODULE_GUIDES.slice(i, i + 2);
    pair.forEach((guide, slotIdx) => {
      const top = 112 + slotIdx * 785;
      const boxH = 745;

      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.strokeRect(m, top, cw - m * 2, boxH);

      ctx.fillStyle = '#eef2ff';
      ctx.fillRect(m + 2, top + 2, cw - m * 2 - 4, 66);
      ctx.fillStyle = '#1e2978';
      ctx.font = `bold 25px ${fontBase}`;
      ctx.fillText(`मॉड्यूल ${guide.order}: ${guide.title}`, m + 22, top + 44);
      ctx.fillStyle = '#475569';
      ctx.font = `bold 16px ${fontBase}`;
      ctx.fillText(guide.section, cw - m - 250, top + 42);

      let ty = top + 110;
      const contentW = cw - m * 2 - 48;

      ctx.fillStyle = '#0f172a';
      ctx.font = `bold 20px ${fontBase}`;
      ctx.fillText('यह मॉड्यूल क्या करता है:', m + 24, ty);
      ty += 34;

      ctx.fillStyle = '#334155';
      ctx.font = `19px ${fontBase}`;
      for (const ln of wrapCanvasText(ctx, guide.summaryHindi, contentW)) {
        ctx.fillText(ln, m + 24, ty);
        ty += 28;
      }

      ty += 14;
      ctx.fillStyle = '#0f766e';
      ctx.font = `bold 18px ${fontBase}`;
      ctx.fillText(`मुख्य बटन: ${guide.keyButtons.join('  |  ')}`, m + 24, ty);
      ty += 42;

      ctx.fillStyle = '#0f172a';
      ctx.font = `bold 20px ${fontBase}`;
      ctx.fillText('कैसे उपयोग करें (चरण-दर-चरण):', m + 24, ty);
      ty += 36;

      guide.stepsHindi.forEach((step, sIdx) => {
        ctx.fillStyle = '#1e2978';
        ctx.font = `bold 19px ${fontBase}`;
        ctx.fillText(`${sIdx + 1}.`, m + 24, ty);

        ctx.fillStyle = '#1e293b';
        ctx.font = `19px ${fontBase}`;
        const stepLines = wrapCanvasText(ctx, step, contentW - 38);
        stepLines.forEach((ln) => {
          ctx.fillText(ln, m + 58, ty);
          ty += 28;
        });
        ty += 10;
      });

      ctx.fillStyle = '#64748b';
      ctx.font = `bold 16px ${fontBase}`;
      ctx.fillText(`अगला जुड़ा मॉड्यूल: ${guide.nextStepLabel}`, m + 24, top + boxH - 22);
    });

    ctx.fillStyle = '#64748b';
    ctx.font = `17px ${fontBase}`;
    ctx.fillText(`पृष्ठ ${pageNo} / ${totalPages} | School World Library Management Guide`, m, ch - 40);
    doc.addImage(c.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, pageW, pageH);
  }

  return doc;
}

export function buildWalkthroughPdfDoc(lang: GuideLang = 'english', data: any = {}): jsPDF {
  const preview = getGuidePreview(data);
  if (lang === 'hindi') {
    return buildHindiCanvasWalkthroughPdf();
  }
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 12;
  const totalModules = MODULE_GUIDES.length;

  // PAGE 1: COVER + WORKFLOW + INDEX
  doc.setFillColor(30, 41, 120);
  doc.rect(0, 0, pageW, 34, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(255, 255, 255);
  doc.text('School World ERP - Complete System Walkthrough & Visual Guide', margin, 16);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(219, 234, 254);
  doc.text(
    `Illustrated Module-by-Module User Manual (${totalModules} Modules | Visual Screen Previews | Step-by-Step SOP)`,
    margin,
    25
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('How Everything Connects (End-to-End Library Lifecycle)', margin, 44);

  const flowLabels = [
    '1. Acquisitions / Bulk CSV',
    '2. Catalog & Barcodes',
    '3. Racks & Shelves',
    '4. Members & Cards',
    '5. Circulation / RFID',
    '6. Fines & Receipts',
    '7. Audit & Binding',
    '8. Reports & Settings',
  ];
  const boxW = (pageW - margin * 2 - 9) / 4;
  flowLabels.forEach((lbl, idx) => {
    const row = Math.floor(idx / 4);
    const col = idx % 4;
    const bx = margin + col * (boxW + 3);
    const by = 48 + row * 14;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(bx, by, boxW, 10, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(30, 41, 120);
    doc.text(lbl, bx + 2.5, by + 6.3);
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(`All ${totalModules} Modules Quick Index`, margin, 83);

  let iy = 88;
  MODULE_GUIDES.forEach((m, idx) => {
    if (idx % 2 === 0) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, iy - 3.5, pageW - margin * 2, 10.3, 'F');
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(30, 41, 120);
    doc.text(`${m.order}. ${m.title}`, margin + 2, iy + 0.4);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(71, 85, 105);
    const summaryText = pdfSafeText(lang === 'hinglish' ? m.summaryHi : m.summaryEn);
    const summaryShort = doc.splitTextToSize(summaryText, pageW - margin * 2 - 58);
    doc.text(summaryShort[0] + (summaryShort.length > 1 ? '...' : ''), margin + 56, iy + 0.4);
    doc.setTextColor(100, 116, 139);
    doc.text(pdfSafeText(`Key: ${m.keyButtons.slice(0, 3).join(' | ')}`), margin + 56, iy + 4.4);
    iy += 10.6;
  });

  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('Page 1 | School World Library Management Guide', margin, pageH - 8);

  // PAGES 2..N: 2 MODULES PER PAGE WITH SCREEN PREVIEW + STEPS
  for (let i = 0; i < MODULE_GUIDES.length; i += 2) {
    doc.addPage();
    const pageNo = Math.floor(i / 2) + 2;

    doc.setFillColor(248, 250, 252);
    doc.rect(0, 0, pageW, 13, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.line(0, 13, pageW, 13);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 120);
    doc.text('School World Library ERP - Illustrated Module Walkthrough', margin, 8.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Modules ${i + 1}-${Math.min(i + 2, totalModules)} of ${totalModules}`,
      pageW - margin - 32,
      8.5
    );

    const pair = MODULE_GUIDES.slice(i, i + 2);
    pair.forEach((guide, slotIdx) => {
      const cardTop = 18 + slotIdx * 132;
      const cardH = 124;

      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(margin, cardTop, pageW - margin * 2, cardH, 2.5, 2.5, 'FD');

      doc.setFillColor(238, 242, 255);
      doc.roundedRect(margin + 0.5, cardTop + 0.5, pageW - margin * 2 - 1, 11, 2, 2, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(30, 41, 120);
      doc.text(pdfSafeText(`Module ${guide.order}: ${guide.title}`), margin + 4, cardTop + 7.6);
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text(guide.section, pageW - margin - 44, cardTop + 7.4);

      const previewX = margin + 4;
      const previewY = cardTop + 15;
      const previewW = 78;
      const previewH = 54;
      drawPdfScreenMockup(doc, guide, previewX, previewY, previewW, previewH, data);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(15, 23, 42);
      doc.text('Main Action Buttons:', previewX, previewY + previewH + 6.5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(30, 41, 120);
      const btnLines = doc.splitTextToSize(pdfSafeText(guide.keyButtons.join('  |  ')), previewW);
      doc.text(btnLines, previewX, previewY + previewH + 11.5);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(71, 85, 105);
      doc.text(pdfSafeText(`Next Connected Module: ${guide.nextStepLabel}`), previewX, previewY + previewH + 25);

      const rx = previewX + previewW + 6;
      const rw = pageW - margin - rx - 4;
      let ty = cardTop + 19;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      doc.text(lang === 'hinglish' ? 'Ye Module Kya Karta Hai:' : 'What This Module Does:', rx, ty);
      ty += 4.5;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(51, 65, 85);
      const descLines = doc.splitTextToSize(
        pdfSafeText(lang === 'hinglish' ? guide.summaryHi : guide.summaryEn),
        rw
      );
      doc.text(descLines, rx, ty);
      ty += descLines.length * 4 + 4;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      doc.text(lang === 'hinglish' ? 'Kaise Use Karein (Step-by-Step):' : 'Step-by-Step How to Use:', rx, ty);
      ty += 5;

      const steps = lang === 'hinglish' ? guide.stepsHi : guide.stepsEn;
      steps.forEach((step, sIdx) => {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.8);
        doc.setTextColor(30, 41, 120);
        doc.text(`${sIdx + 1}.`, rx, ty);

        doc.setFont('helvetica', 'normal');
        doc.setTextColor(51, 65, 85);
        const sLines = doc.splitTextToSize(pdfSafeText(step), rw - 5);
        doc.text(sLines, rx + 4.5, ty);
        ty += sLines.length * 3.8 + 2.2;
      });
    });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`Page ${pageNo} | School World Library Management Guide`, margin, pageH - 7);
  }

  return doc;
}
