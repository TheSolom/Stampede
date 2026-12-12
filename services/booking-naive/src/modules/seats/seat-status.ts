export const SeatStatus = {
    Available: 'available',
    Sold: 'sold',
} as const;

export type SeatStatus = (typeof SeatStatus)[keyof typeof SeatStatus];
