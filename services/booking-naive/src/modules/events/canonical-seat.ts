const SEATS_PER_ROW = 10;
const ROWS_PER_SECTION = 10;

export function formatCanonicalSeat(index: number): {
    seatId: string;
    section: string;
    rowLabel: string;
    seatNumber: string;
} {
    const seatsPerSection = SEATS_PER_ROW * ROWS_PER_SECTION;
    const sectionIndex = Math.floor(index / seatsPerSection);
    const inSection = index % seatsPerSection;
    const rowIndex = Math.floor(inSection / SEATS_PER_ROW) + 1;
    const seatIndex = (inSection % SEATS_PER_ROW) + 1;

    const section =
        String.fromCodePoint(65 + (sectionIndex % 26)) +
        (sectionIndex >= 26 ? String(Math.floor(sectionIndex / 26)) : '');
    const rowLabel = `R${String(rowIndex).padStart(2, '0')}`;
    const seatNumber = `S${String(seatIndex).padStart(2, '0')}`;

    return {
        seatId: `SEC-${section}-${rowLabel}-${seatNumber}`,
        section,
        rowLabel,
        seatNumber,
    };
}
