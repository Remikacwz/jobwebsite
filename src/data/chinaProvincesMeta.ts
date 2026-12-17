// Auto-computed camera focus bounds & exact Albers sub-city pins for all 34 provincial units of China
export interface ProvinceSubCityPin {
  name: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
}

export interface ChinaProvinceMeta {
  adcode: number;
  name: string;
  shortName: string;
  group: string;
  camera: { cx: number; cy: number; zoom: number };
  subCities: ProvinceSubCityPin[];
  industries: string[];
}

export const CHINA_PROVINCE_META: Record<number, ChinaProvinceMeta> = {
  "110000": {
    "adcode": 110000,
    "name": "北京市",
    "shortName": "北京",
    "group": "华北",
    "camera": {
      "cx": 419.6,
      "cy": 179.8,
      "zoom": 3.1
    },
    "subCities": [
      {
        "name": "北京",
        "x": 419.6,
        "y": 184,
        "dx": 20,
        "dy": -16
      }
    ],
    "industries": [
      "all",
      "ai_llm",
      "internet_software",
      "defense_aero"
    ]
  },
  "120000": {
    "adcode": 120000,
    "name": "天津市",
    "shortName": "天津",
    "group": "华北",
    "camera": {
      "cx": 429.1,
      "cy": 188.1,
      "zoom": 3.1
    },
    "subCities": [
      {
        "name": "天津",
        "x": 427.6,
        "y": 192.5,
        "dx": 20,
        "dy": -14
      }
    ],
    "industries": [
      "all",
      "equipment_mfg",
      "semiconductor",
      "energy_power"
    ]
  },
  "130000": {
    "adcode": 130000,
    "name": "河北省",
    "shortName": "河北",
    "group": "华北",
    "camera": {
      "cx": 422.6,
      "cy": 190.6,
      "zoom": 3.1
    },
    "subCities": [
      {
        "name": "石家庄",
        "x": 405.6,
        "y": 207.2,
        "dx": -24,
        "dy": 14
      },
      {
        "name": "保定",
        "x": 412.9,
        "y": 196.8,
        "dx": 22,
        "dy": -14
      },
      {
        "name": "唐山",
        "x": 435.2,
        "y": 185.1,
        "dx": 24,
        "dy": -10
      }
    ],
    "industries": [
      "all",
      "auto_ev",
      "energy_power",
      "equipment_mfg"
    ]
  },
  "140000": {
    "adcode": 140000,
    "name": "山西省",
    "shortName": "山西",
    "group": "华北",
    "camera": {
      "cx": 387.1,
      "cy": 213.2,
      "zoom": 3.1
    },
    "subCities": [
      {
        "name": "太原",
        "x": 388.6,
        "y": 210.7,
        "dx": 22,
        "dy": -14
      }
    ],
    "industries": [
      "all",
      "energy_power",
      "chemical_materials",
      "equipment_mfg"
    ]
  },
  "150000": {
    "adcode": 150000,
    "name": "内蒙古自治区",
    "shortName": "内蒙古",
    "group": "华北",
    "camera": {
      "cx": 365.4,
      "cy": 123.4,
      "zoom": 1.75
    },
    "subCities": [
      {
        "name": "呼和浩特",
        "x": 379,
        "y": 176.9,
        "dx": -22,
        "dy": 16
      },
      {
        "name": "包头",
        "x": 363,
        "y": 180.1,
        "dx": -24,
        "dy": -16
      },
      {
        "name": "鄂尔多斯",
        "x": 363.1,
        "y": 192.2,
        "dx": 24,
        "dy": 18
      }
    ],
    "industries": [
      "all",
      "energy_power",
      "chemical_materials",
      "finance_bank"
    ]
  },
  "210000": {
    "adcode": 210000,
    "name": "辽宁省",
    "shortName": "辽宁",
    "group": "东北",
    "camera": {
      "cx": 467.5,
      "cy": 162.4,
      "zoom": 3.1
    },
    "subCities": [
      {
        "name": "沈阳",
        "x": 475.1,
        "y": 153,
        "dx": -22,
        "dy": -18
      },
      {
        "name": "大连",
        "x": 465.9,
        "y": 188.7,
        "dx": 24,
        "dy": 14
      }
    ],
    "industries": [
      "all",
      "defense_aero",
      "equipment_mfg",
      "internet_software"
    ]
  },
  "220000": {
    "adcode": 220000,
    "name": "吉林省",
    "shortName": "吉林",
    "group": "东北",
    "camera": {
      "cx": 493.6,
      "cy": 130.6,
      "zoom": 3.1
    },
    "subCities": [
      {
        "name": "长春",
        "x": 485.8,
        "y": 127.1,
        "dx": 22,
        "dy": -14
      }
    ],
    "industries": [
      "all",
      "auto_ev",
      "equipment_mfg",
      "pharma_medical"
    ]
  },
  "230000": {
    "adcode": 230000,
    "name": "黑龙江省",
    "shortName": "黑龙江",
    "group": "东北",
    "camera": {
      "cx": 491.4,
      "cy": 72.8,
      "zoom": 2.56
    },
    "subCities": [
      {
        "name": "哈尔滨",
        "x": 491.4,
        "y": 103.2,
        "dx": 24,
        "dy": -14
      },
      {
        "name": "大庆",
        "x": 477.5,
        "y": 96.4,
        "dx": -26,
        "dy": -16
      }
    ],
    "industries": [
      "all",
      "defense_aero",
      "energy_power",
      "equipment_mfg"
    ]
  },
  "310000": {
    "adcode": 310000,
    "name": "上海市",
    "shortName": "上海",
    "group": "华东",
    "camera": {
      "cx": 480.1,
      "cy": 276.5,
      "zoom": 3.1
    },
    "subCities": [
      {
        "name": "上海",
        "x": 479.8,
        "y": 276.7,
        "dx": 22,
        "dy": -14
      }
    ],
    "industries": [
      "all",
      "semiconductor",
      "ai_llm",
      "finance_bank"
    ]
  },
  "320000": {
    "adcode": 320000,
    "name": "江苏省",
    "shortName": "江苏",
    "group": "华东",
    "camera": {
      "cx": 455.2,
      "cy": 259.6,
      "zoom": 3.1
    },
    "subCities": [
      {
        "name": "南京",
        "x": 453.1,
        "y": 271.2,
        "dx": -24,
        "dy": -16
      },
      {
        "name": "苏州",
        "x": 471.2,
        "y": 277.3,
        "dx": 24,
        "dy": 12
      },
      {
        "name": "无锡",
        "x": 468.3,
        "y": 275.6,
        "dx": 18,
        "dy": -22
      }
    ],
    "industries": [
      "all",
      "semiconductor",
      "robotics_auto",
      "energy_power"
    ]
  },
  "330000": {
    "adcode": 330000,
    "name": "浙江省",
    "shortName": "浙江",
    "group": "华东",
    "camera": {
      "cx": 470.3,
      "cy": 302.3,
      "zoom": 3.1
    },
    "subCities": [
      {
        "name": "杭州",
        "x": 469,
        "y": 289.7,
        "dx": -22,
        "dy": -18
      },
      {
        "name": "宁波",
        "x": 483.2,
        "y": 292,
        "dx": 24,
        "dy": 12
      }
    ],
    "industries": [
      "all",
      "internet_software",
      "ai_llm",
      "auto_ev"
    ]
  },
  "340000": {
    "adcode": 340000,
    "name": "安徽省",
    "shortName": "安徽",
    "group": "华东",
    "camera": {
      "cx": 438.8,
      "cy": 273.5,
      "zoom": 3.1
    },
    "subCities": [
      {
        "name": "合肥",
        "x": 438.7,
        "y": 276,
        "dx": -22,
        "dy": -16
      },
      {
        "name": "芜湖",
        "x": 450.3,
        "y": 280.1,
        "dx": 24,
        "dy": 14
      }
    ],
    "industries": [
      "all",
      "auto_ev",
      "semiconductor",
      "equipment_mfg"
    ]
  },
  "350000": {
    "adcode": 350000,
    "name": "福建省",
    "shortName": "福建",
    "group": "华东",
    "camera": {
      "cx": 456.3,
      "cy": 342.4,
      "zoom": 3.1
    },
    "subCities": [
      {
        "name": "福州",
        "x": 468,
        "y": 338.6,
        "dx": 24,
        "dy": -16
      },
      {
        "name": "厦门",
        "x": 458.3,
        "y": 358.4,
        "dx": 22,
        "dy": 16
      },
      {
        "name": "宁德",
        "x": 469.5,
        "y": 331.5,
        "dx": -22,
        "dy": -22
      }
    ],
    "industries": [
      "all",
      "auto_ev",
      "semiconductor",
      "finance_bank"
    ]
  },
  "360000": {
    "adcode": 360000,
    "name": "江西省",
    "shortName": "江西",
    "group": "华东",
    "camera": {
      "cx": 432.3,
      "cy": 329.8,
      "zoom": 3.1
    },
    "subCities": [
      {
        "name": "南昌",
        "x": 429.8,
        "y": 313.6,
        "dx": 22,
        "dy": -14
      },
      {
        "name": "赣州",
        "x": 424.1,
        "y": 347.1,
        "dx": 22,
        "dy": 14
      }
    ],
    "industries": [
      "all",
      "defense_aero",
      "energy_power",
      "chemical_materials"
    ]
  },
  "370000": {
    "adcode": 370000,
    "name": "山东省",
    "shortName": "山东",
    "group": "华东",
    "camera": {
      "cx": 445.1,
      "cy": 223.5,
      "zoom": 3.1
    },
    "subCities": [
      {
        "name": "济南",
        "x": 430.5,
        "y": 220.6,
        "dx": -24,
        "dy": -14
      },
      {
        "name": "青岛",
        "x": 460.5,
        "y": 223.1,
        "dx": 24,
        "dy": 12
      },
      {
        "name": "烟台",
        "x": 467.3,
        "y": 205.6,
        "dx": 20,
        "dy": -20
      }
    ],
    "industries": [
      "all",
      "equipment_mfg",
      "chemical_materials",
      "energy_power"
    ]
  },
  "410000": {
    "adcode": 410000,
    "name": "河南省",
    "shortName": "河南",
    "group": "华中",
    "camera": {
      "cx": 400.9,
      "cy": 255,
      "zoom": 3.1
    },
    "subCities": [
      {
        "name": "郑州",
        "x": 401.4,
        "y": 246,
        "dx": 22,
        "dy": -16
      },
      {
        "name": "洛阳",
        "x": 390.7,
        "y": 248.4,
        "dx": -26,
        "dy": 14
      }
    ],
    "industries": [
      "all",
      "equipment_mfg",
      "auto_ev",
      "energy_power"
    ]
  },
  "420000": {
    "adcode": 420000,
    "name": "湖北省",
    "shortName": "湖北",
    "group": "华中",
    "camera": {
      "cx": 393.1,
      "cy": 289.8,
      "zoom": 3.1
    },
    "subCities": [
      {
        "name": "武汉",
        "x": 412.3,
        "y": 293.3,
        "dx": 22,
        "dy": -16
      },
      {
        "name": "襄阳",
        "x": 390,
        "y": 278.8,
        "dx": -24,
        "dy": -14
      }
    ],
    "industries": [
      "all",
      "auto_ev",
      "semiconductor",
      "telecom_carrier"
    ]
  },
  "430000": {
    "adcode": 430000,
    "name": "湖南省",
    "shortName": "湖南",
    "group": "华中",
    "camera": {
      "cx": 388.7,
      "cy": 332.6,
      "zoom": 3.1
    },
    "subCities": [
      {
        "name": "长沙",
        "x": 401.5,
        "y": 321.6,
        "dx": 22,
        "dy": -14
      },
      {
        "name": "株洲",
        "x": 403.8,
        "y": 326,
        "dx": 24,
        "dy": 16
      }
    ],
    "industries": [
      "all",
      "equipment_mfg",
      "defense_aero",
      "auto_ev"
    ]
  },
  "440000": {
    "adcode": 440000,
    "name": "广东省",
    "shortName": "广东",
    "group": "华南",
    "camera": {
      "cx": 411.7,
      "cy": 383.4,
      "zoom": 3.1
    },
    "subCities": [
      {
        "name": "深圳",
        "x": 418.8,
        "y": 385.2,
        "dx": 24,
        "dy": 16
      },
      {
        "name": "广州",
        "x": 409.8,
        "y": 379.3,
        "dx": -26,
        "dy": -16
      },
      {
        "name": "东莞",
        "x": 415.1,
        "y": 380.1,
        "dx": 22,
        "dy": -20
      }
    ],
    "industries": [
      "all",
      "internet_software",
      "auto_ev",
      "semiconductor"
    ]
  },
  "450000": {
    "adcode": 450000,
    "name": "广西壮族自治区",
    "shortName": "广西",
    "group": "华南",
    "camera": {
      "cx": 356.4,
      "cy": 373.6,
      "zoom": 3.1
    },
    "subCities": [
      {
        "name": "南宁",
        "x": 358.5,
        "y": 386.1,
        "dx": -22,
        "dy": 14
      },
      {
        "name": "柳州",
        "x": 368.7,
        "y": 368.5,
        "dx": 22,
        "dy": -16
      }
    ],
    "industries": [
      "all",
      "auto_ev",
      "energy_power",
      "equipment_mfg"
    ]
  },
  "460000": {
    "adcode": 460000,
    "name": "海南省",
    "shortName": "海南",
    "group": "华南",
    "camera": {
      "cx": 391.7,
      "cy": 426.4,
      "zoom": 3.1
    },
    "subCities": [
      {
        "name": "海口",
        "x": 379.6,
        "y": 416.4,
        "dx": 22,
        "dy": -14
      },
      {
        "name": "三亚",
        "x": 373.1,
        "y": 436.8,
        "dx": 22,
        "dy": 14
      }
    ],
    "industries": [
      "all",
      "energy_power",
      "finance_bank",
      "consumer_ecom"
    ]
  },
  "500000": {
    "adcode": 500000,
    "name": "重庆市",
    "shortName": "重庆",
    "group": "西南",
    "camera": {
      "cx": 348.5,
      "cy": 301.8,
      "zoom": 3.1
    },
    "subCities": [
      {
        "name": "重庆",
        "x": 337.7,
        "y": 309.7,
        "dx": 22,
        "dy": -14
      }
    ],
    "industries": [
      "all",
      "auto_ev",
      "defense_aero",
      "semiconductor"
    ]
  },
  "510000": {
    "adcode": 510000,
    "name": "四川省",
    "shortName": "四川",
    "group": "西南",
    "camera": {
      "cx": 303.2,
      "cy": 302.3,
      "zoom": 2.74
    },
    "subCities": [
      {
        "name": "成都",
        "x": 313.4,
        "y": 297.1,
        "dx": -24,
        "dy": -16
      },
      {
        "name": "绵阳",
        "x": 319.3,
        "y": 287.8,
        "dx": 22,
        "dy": -18
      },
      {
        "name": "宜宾",
        "x": 319,
        "y": 319.2,
        "dx": 22,
        "dy": 16
      }
    ],
    "industries": [
      "all",
      "defense_aero",
      "internet_software",
      "semiconductor"
    ]
  },
  "520000": {
    "adcode": 520000,
    "name": "贵州省",
    "shortName": "贵州",
    "group": "西南",
    "camera": {
      "cx": 338.5,
      "cy": 340.1,
      "zoom": 3.1
    },
    "subCities": [
      {
        "name": "贵阳",
        "x": 339.2,
        "y": 343.1,
        "dx": 22,
        "dy": -14
      }
    ],
    "industries": [
      "all",
      "defense_aero",
      "energy_power",
      "telecom_carrier"
    ]
  },
  "530000": {
    "adcode": 530000,
    "name": "云南省",
    "shortName": "云南",
    "group": "西南",
    "camera": {
      "cx": 289.7,
      "cy": 358.9,
      "zoom": 2.8
    },
    "subCities": [
      {
        "name": "昆明",
        "x": 300.3,
        "y": 363.4,
        "dx": 22,
        "dy": -14
      }
    ],
    "industries": [
      "all",
      "energy_power",
      "chemical_materials",
      "finance_bank"
    ]
  },
  "540000": {
    "adcode": 540000,
    "name": "西藏自治区",
    "shortName": "西藏",
    "group": "西南",
    "camera": {
      "cx": 168.6,
      "cy": 274.3,
      "zoom": 1.77
    },
    "subCities": [
      {
        "name": "拉萨",
        "x": 187.5,
        "y": 300.1,
        "dx": 22,
        "dy": -14
      }
    ],
    "industries": [
      "all",
      "energy_power",
      "telecom_carrier",
      "finance_bank"
    ]
  },
  "610000": {
    "adcode": 610000,
    "name": "陕西省",
    "shortName": "陕西",
    "group": "西北",
    "camera": {
      "cx": 352.8,
      "cy": 237.8,
      "zoom": 2.82
    },
    "subCities": [
      {
        "name": "西安",
        "x": 358.6,
        "y": 253.7,
        "dx": 22,
        "dy": -16
      },
      {
        "name": "宝鸡",
        "x": 342.9,
        "y": 254,
        "dx": -26,
        "dy": 14
      }
    ],
    "industries": [
      "all",
      "defense_aero",
      "energy_power",
      "semiconductor"
    ]
  },
  "620000": {
    "adcode": 620000,
    "name": "甘肃省",
    "shortName": "甘肃",
    "group": "西北",
    "camera": {
      "cx": 283.6,
      "cy": 214.5,
      "zoom": 2.16
    },
    "subCities": [
      {
        "name": "兰州",
        "x": 311.5,
        "y": 234.6,
        "dx": 22,
        "dy": -14
      }
    ],
    "industries": [
      "all",
      "energy_power",
      "chemical_materials",
      "defense_aero"
    ]
  },
  "630000": {
    "adcode": 630000,
    "name": "青海省",
    "shortName": "青海",
    "group": "西北",
    "camera": {
      "cx": 242.4,
      "cy": 238,
      "zoom": 2.73
    },
    "subCities": [
      {
        "name": "西宁",
        "x": 293.2,
        "y": 227.8,
        "dx": 22,
        "dy": -14
      }
    ],
    "industries": [
      "all",
      "energy_power",
      "chemical_materials",
      "finance_bank"
    ]
  },
  "640000": {
    "adcode": 640000,
    "name": "宁夏回族自治区",
    "shortName": "宁夏",
    "group": "西北",
    "camera": {
      "cx": 330.5,
      "cy": 220,
      "zoom": 3.1
    },
    "subCities": [
      {
        "name": "银川",
        "x": 332.7,
        "y": 206.3,
        "dx": 22,
        "dy": -14
      }
    ],
    "industries": [
      "all",
      "energy_power",
      "chemical_materials",
      "finance_bank"
    ]
  },
  "650000": {
    "adcode": 650000,
    "name": "新疆维吾尔自治区",
    "shortName": "新疆",
    "group": "西北",
    "camera": {
      "cx": 151.8,
      "cy": 149.5,
      "zoom": 1.75
    },
    "subCities": [
      {
        "name": "乌鲁木齐",
        "x": 180.9,
        "y": 133,
        "dx": 24,
        "dy": -14
      },
      {
        "name": "克拉玛依",
        "x": 163,
        "y": 109.3,
        "dx": -28,
        "dy": -16
      }
    ],
    "industries": [
      "all",
      "energy_power",
      "chemical_materials",
      "finance_bank"
    ]
  },
  "710000": {
    "adcode": 710000,
    "name": "台湾省",
    "shortName": "台湾",
    "group": "港澳台",
    "camera": {
      "cx": 492.6,
      "cy": 359.1,
      "zoom": 3.1
    },
    "subCities": [
      {
        "name": "台北",
        "x": 492.8,
        "y": 346.7,
        "dx": 20,
        "dy": -16
      },
      {
        "name": "新竹",
        "x": 487.2,
        "y": 350.2,
        "dx": -24,
        "dy": 14
      }
    ],
    "industries": [
      "all",
      "semiconductor",
      "internet_software"
    ]
  },
  "810000": {
    "adcode": 810000,
    "name": "香港特别行政区",
    "shortName": "香港",
    "group": "港澳台",
    "camera": {
      "cx": 419.8,
      "cy": 387.1,
      "zoom": 3.1
    },
    "subCities": [
      {
        "name": "香港",
        "x": 420.2,
        "y": 387.5,
        "dx": 22,
        "dy": -12
      }
    ],
    "industries": [
      "all",
      "finance_bank",
      "internet_software"
    ]
  },
  "820000": {
    "adcode": 820000,
    "name": "澳门特别行政区",
    "shortName": "澳门",
    "group": "港澳台",
    "camera": {
      "cx": 413.9,
      "cy": 390,
      "zoom": 3.1
    },
    "subCities": [
      {
        "name": "澳门",
        "x": 413.7,
        "y": 389.6,
        "dx": -22,
        "dy": 12
      }
    ],
    "industries": [
      "all",
      "finance_bank",
      "consumer_ecom"
    ]
  }
};
