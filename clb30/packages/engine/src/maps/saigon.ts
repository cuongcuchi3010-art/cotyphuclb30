import { buildMap } from './build.js';

/** Bản đồ Sài Gòn: giá tăng dần theo chiều đi */
export const SAIGON = buildMap('saigon', 'Sài Gòn', [
  {
    groups: [
      {
        id: 'sg-a',
        color: '#8d6e63',
        cities: [
          ['Củ Chi', 60],
          ['Hóc Môn', 70],
        ],
      },
      {
        id: 'sg-b',
        color: '#26c6da',
        cities: [
          ['Bình Tân', 100],
          ['Tân Bình', 100],
          ['Gò Vấp', 120],
        ],
      },
    ],
    resort: ['Cần Giờ', 200],
  },
  {
    groups: [
      {
        id: 'sg-c',
        color: '#ec407a',
        cities: [
          ['Thủ Đức', 140],
          ['Bình Thạnh', 160],
        ],
      },
      {
        id: 'sg-d',
        color: '#ff9800',
        cities: [
          ['Phú Nhuận', 180],
          ['Quận 10', 180],
          ['Quận 5', 200],
        ],
      },
    ],
    resort: ['Vũng Tàu', 200],
  },
  {
    groups: [
      {
        id: 'sg-e',
        color: '#e53935',
        cities: [
          ['Quận 4', 220],
          ['Quận 7', 240],
        ],
      },
      {
        id: 'sg-f',
        color: '#fdd835',
        cities: [
          ['Quận 3', 260],
          ['Thảo Điền', 260],
          ['Phú Mỹ Hưng', 280],
        ],
      },
    ],
    resort: ['Đà Lạt', 200],
  },
  {
    groups: [
      {
        id: 'sg-g',
        color: '#43a047',
        cities: [
          ['Bến Thành', 300],
          ['Nguyễn Huệ', 320],
        ],
      },
      {
        id: 'sg-h',
        color: '#3949ab',
        cities: [
          ['Bạch Đằng', 340],
          ['Thủ Thiêm', 360],
          ['Đồng Khởi', 400],
        ],
      },
    ],
    resort: ['Mũi Né', 200],
  },
]);
