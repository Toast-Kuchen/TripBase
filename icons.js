// Icon-Satz: eigene Linien-Icons (24er Raster) als Inline-SVG, ohne Abhängigkeit. Farbe über currentColor.
const p=d=>`<path d="${d}"/>`,dot=(x,y)=>`<circle cx="${x}" cy="${y}" r="1.4" fill="currentColor" stroke="none"/>`;
const P={
 home:p('M4 11l8-7 8 7M6 10v9h12v-9M10 19v-5h4v5'),
 list:p('M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01'),
 cal:p('M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM16 3v4M8 3v4M4 11h16'),
 calplus:p('M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM16 3v4M8 3v4M4 11h16M12 14v4M10 16h4'),
 sliders:p('M4 7h10M18 7h2M4 17h2M10 17h10')+'<circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
 dash:p('M4 4h6v7H4zM14 4h6v4h-6zM14 12h6v8h-6zM4 15h6v5H4z'),
 pin:p('M12 21s-6-5.2-6-10a6 6 0 0 1 12 0c0 4.8-6 10-6 10zM10 11a2 2 0 1 0 4 0a2 2 0 1 0-4 0'),
 map:p('M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14'),
 ticket:p('M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4zM14 7v2M14 11v2M14 15v2'),
 dots:dot(5,12)+dot(12,12)+dot(19,12),
 dotsv:dot(12,5)+dot(12,12)+dot(12,19),
 plane:p('M21 15l-8-3V5.5a1.5 1.5 0 0 0-3 0V12l-8 3v2l8-1.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-3.5l8 1.5z'),
 bed:p('M3 19V6M3 15h18M21 19v-5a3 3 0 0 0-3-3h-8v4M5.5 11a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0'),
 train:p('M7 3h10a2 2 0 0 1 2 2v10a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V5a2 2 0 0 1 2-2zM5 11h14M9 15h.01M15 15h.01M8 18l-2 3M16 18l2 3'),
 bus:p('M5 4h14a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM4 11h16M7 17v2M17 17v2M8 14h.01M16 14h.01'),
 car:p('M4 16v-4l2-5h12l2 5v4zM4 12h16M4 16v2h3v-2M17 16v2h3v-2M7.5 14h.01M16.5 14h.01'),
 ferry:p('M3 17l2 3h14l2-3zM5 17l1-6h12l1 6M9 11V7h6v4M12 4v3'),
 swap:p('M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4'),
 food:p('M6 3v7a2 2 0 0 0 4 0V3M8 3v18M17 21V3c-2 1-3 4-3 8h3'),
 flag:p('M5 21V4M5 5h12l-2 4 2 4H5'),
 bulb:p('M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z'),
 info:p('M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18zM12 11v5M12 8h.01'),
 note:p('M7 3h7l5 5v13H7zM14 3v5h5M9 13h6M9 17h6'),
 clip:p('M15 7l-6.5 6.5a2 2 0 0 0 2.8 2.8L18 9.5a4 4 0 0 0-5.7-5.7l-6.7 6.7a6 6 0 0 0 8.5 8.5L19 14'),
 coins:p('M5 7c0 1.7 3.1 3 7 3s7-1.3 7-3-3.1-3-7-3-7 1.3-7 3zM5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7M5 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5'),
 check:p('M5 12l5 5 9-10'),
 checks:p('M9 6h11M9 12h11M9 18h11M3.5 6l1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2'),
 alert:p('M12 4l9 16H3zM12 10v4M12 17h.01'),
 pencil:p('M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4'),
 trash:p('M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3'),
 bell:p('M6 17v-6a6 6 0 0 1 12 0v6l2 2H4zM10 21h4'),
 share:p('M12 15V3M8 7l4-4 4 4M5 12v8h14v-8'),
 down:p('M12 4v11M8 11l4 4 4-4M5 20h14'),
 receipt:p('M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 21zM9 8h6M9 12h6'),
 left:p('M15 5l-7 7 7 7'),
 right:p('M9 5l7 7-7 7'),
 star:p('M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z'),
 link:p('M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'),
 clock:p('M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18zM12 7v5l3 2'),
 bag:p('M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2'),
 case:p('M4 8h16v11H4zM9 8V5h6v3M4 13h16'),
 cam:p('M4 8h3l2-2h6l2 2h3v11H4zM9 13.5a3 3 0 1 0 6 0a3 3 0 1 0-6 0'),
 cup:p('M5 8h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 9h2a2 2 0 0 1 0 4h-2M7 4v2M11 4v2'),
 route:p('M4 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0M16 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0M8 18h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7'),
 arch:p('M4 5h16v4H4zM6 9v10h12V9M10 13h4'),
 img:p('M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9.5h.01'),
 x:p('M6 6l12 12M18 6L6 18'),
 plus:p('M12 5v14M5 12h14'),
 phone:p('M6.5 3.5h3l1.5 4-2 1.3a11 11 0 0 0 5.2 5.2l1.3-2 4 1.5v3a2 2 0 0 1-2.2 2A16 16 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2z'),
 search:p('M10.5 17a6.5 6.5 0 1 0 0-13a6.5 6.5 0 0 0 0 13zM20 20l-4.8-4.8'),
 shield:p('M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6z'),
 lock:p('M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3'),
 sun:p('M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4'),
 undo:p('M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3'),
 tag:p('M3 12V4h8l10 10-8 8zM7.5 8h.01'),
 rotr:p('M20 4v5h-5M19.4 9A8 8 0 1 0 20 13'),
 rotl:p('M4 4v5h5M4.6 9A8 8 0 1 1 4 13'),
 crop:p('M7 3v14h14M3 7h14v14'),
 wand:p('M4 20L15 9M13 7l4 4M8 3v3M6.5 4.5h3M19 14v3M17.5 15.5h3'),
 scan:p('M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8 9h8M8 12h8M8 15h5'),
 full:p('M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5')
};
/** Icon als Inline-SVG (Größe in px). Unbekannte Namen zeigen ein Etikett statt eines Fehlers. */
export const ic=(n,s=20)=>`<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]||P.tag}</svg>`;
export const ICONS=Object.keys(P);

/** Icon je Buchungs-/Eintragsart und je Orts-/Info-Art. */
export const TYPE_IC={Flug:'plane',Zug:'train',Bus:'bus',Mietwagen:'car',Fähre:'ferry',Transfer:'swap',Unterkunft:'bed',Restaurantreservierung:'food',Restaurant:'food',Reservierung:'food',Aktivität:'flag',Eintrittskarte:'ticket',Ticket:'ticket',Idee:'bulb',Hinweis:'info',Sehenswürdigkeit:'cam',Einkaufen:'bag',Café:'cup',Notfall:'alert',Versicherung:'shield','Visum / Einreise':'note',Tickets:'ticket',Kontakt:'info','Sonstige Buchung':'tag',Sonstiges:'tag'};
export const typeIc=(t,s=20)=>ic(TYPE_IC[t]||'tag',s);
/** Rundes Typ-Symbol für Listenkarten. */
export const badgeIc=(t,s=20)=>`<span class="tic">${typeIc(t,s)}</span>`;
