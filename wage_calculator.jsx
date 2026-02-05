import React, { useState, useEffect } from 'react';

export default function WageCalculator() {
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [records, setRecords] = useState([]);
  const [showBreakDialog, setShowBreakDialog] = useState(false);
  const [currentCalculation, setCurrentCalculation] = useState(null);
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });

  // ローカルストレージから記録を読み込み
  useEffect(() => {
    const loadRecords = async () => {
      try {
        const saved = await window.storage?.get('wage-records', false);
        if (saved && saved.value) {
          const data = JSON.parse(saved.value);
          // 既存の記録に年月情報がない場合は追加
          const updatedData = data.map(record => {
            if (!record.yearMonth) {
              // 日付から年月を推測
              const dateParts = record.date.split('/');
              if (dateParts.length === 3) {
                const year = dateParts[0];
                const month = String(dateParts[1]).padStart(2, '0');
                return { ...record, yearMonth: `${year}-${month}` };
              }
              // 推測できない場合は現在の年月
              const now = new Date();
              return { 
                ...record, 
                yearMonth: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}` 
              };
            }
            return record;
          });
          setRecords(updatedData);
          // 更新した記録を保存
          if (updatedData.some((r, i) => r.yearMonth !== data[i]?.yearMonth)) {
            saveRecords(updatedData);
          }
        }
      } catch (e) {
        console.error('Failed to load records:', e);
      }
    };
    loadRecords();
  }, []);

  // 記録を保存
  const saveRecords = async (newRecords) => {
    try {
      await window.storage?.set('wage-records', JSON.stringify(newRecords), false);
    } catch (e) {
      console.error('Failed to save records:', e);
    }
  };

  // 時間の差分を計算（分単位）
  const calculateMinutes = (start, end) => {
    const startDate = new Date(`2000-01-01T${start}`);
    let endDate = new Date(`2000-01-01T${end}`);
    
    // 日をまたぐ場合
    if (endDate <= startDate) {
      endDate = new Date(`2000-01-02T${end}`);
    }
    
    return (endDate - startDate) / (1000 * 60);
  };

  // 給与計算
  const calculateWage = (start, end, hasBreak) => {
    const totalMinutes = calculateMinutes(start, end);
    const workMinutes = hasBreak ? totalMinutes - 60 : totalMinutes;
    const workHours = workMinutes / 60;

    let wage = 0;
    let breakdown = {
      normal: 0,
      overtime: 0,
      lateNight: 0,
      lateNightOvertime: 0
    };

    // 1時間ごとに計算
    const startDate = new Date(`2000-01-01T${start}`);
    for (let i = 0; i < workMinutes; i += 60) {
      const currentTime = new Date(startDate.getTime() + i * 60 * 1000);
      const hour = currentTime.getHours();
      const currentHour = (i + (hasBreak && totalMinutes - workMinutes <= i ? 60 : 0)) / 60;
      
      const isOvertime = currentHour >= 8;
      const isLateNight = hour >= 22 || hour < 5;

      let hourlyWage = 1262;
      if (isOvertime && isLateNight) {
        hourlyWage = 1262 + 316 + 316;
        breakdown.lateNightOvertime += 1;
      } else if (isOvertime) {
        hourlyWage = 1262 + 316;
        breakdown.overtime += 1;
      } else if (isLateNight) {
        hourlyWage = 1262 + 316;
        breakdown.lateNight += 1;
      } else {
        breakdown.normal += 1;
      }

      wage += hourlyWage;
    }

    // 端数処理（分単位）
    const remainingMinutes = workMinutes % 60;
    if (remainingMinutes > 0) {
      const currentHour = Math.floor(workMinutes / 60);
      const isOvertime = currentHour >= 8;
      const finalTime = new Date(startDate.getTime() + workMinutes * 60 * 1000);
      const isLateNight = finalTime.getHours() >= 22 || finalTime.getHours() < 5;

      let hourlyWage = 1262;
      if (isOvertime && isLateNight) {
        hourlyWage = 1262 + 316 + 316;
      } else if (isOvertime) {
        hourlyWage = 1262 + 316;
      } else if (isLateNight) {
        hourlyWage = 1262 + 316;
      }

      wage += (hourlyWage / 60) * remainingMinutes;
    }

    return {
      wage: Math.round(wage),
      workHours: workHours.toFixed(2),
      breakdown
    };
  };

  // 計算実行
  const handleCalculate = () => {
    if (!startTime || !endTime) {
      alert('出勤時間と退勤時間を入力してください');
      return;
    }

    const totalMinutes = calculateMinutes(startTime, endTime);
    const totalHours = totalMinutes / 60;

    // 6時間以上の場合は休憩確認
    if (totalHours >= 6) {
      setShowBreakDialog(true);
      setCurrentCalculation({ startTime, endTime });
    } else {
      addRecord(startTime, endTime, false);
    }
  };

  // 記録追加
  const addRecord = (start, end, hasBreak) => {
    const result = calculateWage(start, end, hasBreak);
    const now = new Date();
    const yearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    
    const newRecord = {
      id: Date.now(),
      date: new Date().toLocaleDateString('ja-JP'),
      yearMonth: yearMonth,
      startTime: start,
      endTime: end,
      hasBreak,
      ...result
    };

    const newRecords = [newRecord, ...records];
    setRecords(newRecords);
    saveRecords(newRecords);

    setStartTime('');
    setEndTime('');
    setShowBreakDialog(false);
    setCurrentCalculation(null);
  };

  // 記録削除
  const deleteRecord = async (id) => {
    const newRecords = records.filter(r => r.id !== id);
    setRecords(newRecords);
    await saveRecords(newRecords);
  };

  // 合計金額
  const filteredRecords = records.filter(r => r.yearMonth === selectedMonth);
  const totalWage = filteredRecords.reduce((sum, r) => sum + r.wage, 0);

  // 利用可能な月のリストを取得
  const availableMonths = [...new Set(records.map(r => r.yearMonth))].sort().reverse();

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-4">
      <div className="max-w-2xl mx-auto">
        <div className="bg-white rounded-2xl shadow-xl p-6 mb-6">
          <h1 className="text-3xl font-bold text-indigo-900 mb-6 text-center">
            給与計算アプリ
          </h1>

          {/* 入力フォーム */}
          <div className="space-y-4 mb-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                出勤時間
              </label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-4 py-3 border-2 border-gray-300 rounded-lg focus:border-indigo-500 focus:outline-none text-lg"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                退勤時間
              </label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full px-4 py-3 border-2 border-gray-300 rounded-lg focus:border-indigo-500 focus:outline-none text-lg"
              />
            </div>

            <button
              onClick={handleCalculate}
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 px-6 rounded-lg transition-colors text-lg"
            >
              計算する
            </button>
          </div>

          {/* 給与情報 */}
          <div className="bg-indigo-50 rounded-lg p-4 mb-4">
            <div className="text-sm text-gray-600 mb-2">給与設定</div>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div>時給: 1,262円</div>
              <div>残業: +316円</div>
              <div>深夜: +316円</div>
              <div>深夜残業: +632円</div>
            </div>
          </div>
        </div>

        {/* 休憩確認ダイアログ */}
        {showBreakDialog && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-2xl p-6 max-w-sm w-full">
              <h2 className="text-xl font-bold text-gray-900 mb-4">
                休憩ありましたか？
              </h2>
              <p className="text-gray-600 mb-6">
                6時間以上の勤務のため、1時間の休憩確認が必要です。
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => addRecord(currentCalculation.startTime, currentCalculation.endTime, true)}
                  className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 px-6 rounded-lg transition-colors"
                >
                  はい
                </button>
                <button
                  onClick={() => addRecord(currentCalculation.startTime, currentCalculation.endTime, false)}
                  className="flex-1 bg-gray-300 hover:bg-gray-400 text-gray-800 font-bold py-3 px-6 rounded-lg transition-colors"
                >
                  いいえ
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 記録一覧 */}
        {records.length > 0 && (
          <div className="bg-white rounded-2xl shadow-xl p-6">
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                表示月を選択
              </label>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="w-full px-4 py-2 border-2 border-gray-300 rounded-lg focus:border-indigo-500 focus:outline-none"
              >
                {availableMonths.map(month => {
                  const [year, monthNum] = month.split('-');
                  return (
                    <option key={month} value={month}>
                      {year}年{monthNum}月
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="flex justify-between items-center mb-4">
              <h2 className="text-2xl font-bold text-gray-900">勤務記録</h2>
              <div className="text-right">
                <div className="text-sm text-gray-600">
                  {selectedMonth.split('-')[0]}年{selectedMonth.split('-')[1]}月 合計
                </div>
                <div className="text-2xl font-bold text-indigo-600">
                  ¥{totalWage.toLocaleString()}
                </div>
              </div>
            </div>

            {filteredRecords.length === 0 ? (
              <div className="text-center text-gray-500 py-8">
                この月の記録はありません
              </div>
            ) : (
              <div className="space-y-3">
                {filteredRecords.map((record) => (
                <div key={record.id} className="border-2 border-gray-200 rounded-lg p-4 hover:border-indigo-300 transition-colors">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <div className="font-semibold text-gray-900">{record.date}</div>
                      <div className="text-sm text-gray-600">
                        {record.startTime} → {record.endTime}
                        {record.hasBreak && ' (休憩1時間)'}
                      </div>
                      <div className="text-xs text-gray-500 mt-1">
                        勤務時間: {record.workHours}時間
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xl font-bold text-indigo-600">
                        ¥{record.wage.toLocaleString()}
                      </div>
                      <button
                        onClick={() => deleteRecord(record.id)}
                        className="text-xs text-red-500 hover:text-red-700 mt-1"
                      >
                        削除
                      </button>
                    </div>
                  </div>
                  
                  {(record.breakdown.normal > 0 || record.breakdown.overtime > 0 || 
                    record.breakdown.lateNight > 0 || record.breakdown.lateNightOvertime > 0) && (
                    <div className="text-xs text-gray-500 mt-2 pt-2 border-t border-gray-200">
                      {record.breakdown.normal > 0 && `通常: ${record.breakdown.normal}h `}
                      {record.breakdown.overtime > 0 && `残業: ${record.breakdown.overtime}h `}
                      {record.breakdown.lateNight > 0 && `深夜: ${record.breakdown.lateNight}h `}
                      {record.breakdown.lateNightOvertime > 0 && `深夜残業: ${record.breakdown.lateNightOvertime}h`}
                    </div>
                  )}
                </div>
              ))}
            </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}