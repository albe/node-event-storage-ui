/**
 * Count the given timestamps in equally sized time slices.
 *
 * @param {number[]} timestamps
 * @param {number} sliceCount
 * @returns {{start: number, count: number}[]}
 */
export function countPerTimeSlice(timestamps, sliceCount) {
	if (timestamps.length === 0) {
		return [];
	}
	const first = Math.min(...timestamps);
	const sliceSize = Math.ceil((Math.max(...timestamps) - first + 1) / sliceCount);
	const slices = Array.from({ length: sliceCount }, (_, i) => ({ start: first + i * sliceSize, count: 0 }));
	for (const timestamp of timestamps) {
		slices[Math.floor((timestamp - first) / sliceSize)].count++;
	}
	return slices;
}
