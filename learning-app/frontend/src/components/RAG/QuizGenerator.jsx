import React, { useState, useEffect, useRef } from 'react';
import '../../pages/Dashboard.css';

const TIMER_SECONDS = 30;
const XP_PER_CORRECT = 10;
const XP_PER_COMPLETE = 20;

const BADGES = [
  { id: 'first_quiz', label: '🎉 First Quiz!', condition: (score, total) => true },
  { id: 'perfect', label: '🏆 Perfect Score!', condition: (score, total) => score === total },
  { id: 'half', label: '⭐ Half Way!', condition: (score, total) => score >= total / 2 },
  { id: 'speed', label: '⚡ Speed Learner!', condition: (score, total, timeLeft) => timeLeft > 15 },
];

const LEVELS = [
  { name: 'Beginner', min: 0, color: '#aaa' },
  { name: 'Scholar', min: 50, color: '#4caf50' },
  { name: 'Expert', min: 150, color: '#2196f3' },
  { name: 'Master', min: 300, color: '#9c27b0' },
  { name: 'Legend', min: 500, color: '#ff9800' },
];

const getLevel = (xp) => [...LEVELS].reverse().find(l => xp >= l.min) || LEVELS[0];

const QuizGenerator = ({ autoTopic = null, autoSubject = null, autoChapter = null }) => {
  const [formData, setFormData] = useState({ standard: '8', subject: autoSubject || 'Science', chapter: autoChapter || '', topic: autoTopic || '' });
  const [phase, setPhase] = useState('form');
  const [loading, setLoading] = useState(false);
  const [textContent, setTextContent] = useState('');
  const [generatedQuiz, setGeneratedQuiz] = useState(null);
  const [error, setError] = useState('');
  const [currentQ, setCurrentQ] = useState(0);
  const [answers, setAnswers] = useState({});
  const [selectedAnswer, setSelectedAnswer] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [score, setScore] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [timeLeft, setTimeLeft] = useState(TIMER_SECONDS);
  const [timerActive, setTimerActive] = useState(false);
  const [xp, setXp] = useState(() => parseInt(localStorage.getItem('xp') || '0'));
  const [earnedBadges, setEarnedBadges] = useState([]);
  const [xpAnimation, setXpAnimation] = useState(null);
  const [streak, setStreak] = useState(() => parseInt(localStorage.getItem('streak') || '0'));
  const [isSpeaking, setIsSpeaking] = useState(false);
  const timerRef = useRef(null);
  const hasAutoLoaded = useRef(false);
  const token = localStorage.getItem('token');

  useEffect(() => {
    if (timerActive && timeLeft > 0) {
      timerRef.current = setTimeout(() => setTimeLeft(t => t - 1), 1000);
    } else if (timerActive && timeLeft === 0) {
      setFeedback('wrong'); setTimerActive(false);
      setTimeout(() => moveToNext(), 1500);
    }
    return () => clearTimeout(timerRef.current);
  }, [timerActive, timeLeft]);

  useEffect(() => {
    if (autoTopic && autoSubject && !hasAutoLoaded.current) {
      hasAutoLoaded.current = true;
      setFormData(prev => ({ ...prev, subject: autoSubject, chapter: autoChapter || autoTopic, topic: autoTopic }));
      handleGenerateText(autoSubject, autoTopic);
    }
  }, [autoTopic, autoSubject, autoChapter]);

  const speak = (text) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 0.9;
      u.onstart = () => setIsSpeaking(true);
      u.onend = () => setIsSpeaking(false);
      window.speechSynthesis.speak(u);
    }
  };

  const stopSpeaking = () => { window.speechSynthesis.cancel(); setIsSpeaking(false); };

  const handleGenerateText = async (subject, topic, e) => {
    if (e) e.preventDefault();
    setLoading(true); setError(''); setTextContent(''); setPhase('reading');
    try {
      const res = await fetch('http://localhost:5000/api/generate-text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ subject: subject || formData.subject, topic: topic || formData.topic })
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error || 'Failed'); }
      const data = await res.json();
      setTextContent(data.content);
    } catch (err) { setError(err.message); setPhase('form'); }
    finally { setLoading(false); }
  };

  const handleDoneReading = async () => {
    stopSpeaking(); setLoading(true); setError(''); setPhase('quiz');
    setCurrentQ(0); setAnswers({}); setScore(0); setSelectedAnswer(null); setFeedback(null);
    try {
      const res = await fetch('http://localhost:5000/api/generate-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ subject: formData.subject, chapter: formData.chapter || formData.topic, topic: formData.topic, level: 1 })
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error || 'Failed'); }
      const data = await res.json();
      setGeneratedQuiz(data); setTimeLeft(TIMER_SECONDS); setTimerActive(true);
    } catch (err) { setError(err.message); setPhase('reading'); }
    finally { setLoading(false); }
  };

  const addXP = (amount) => setXp(prev => { const n = prev + amount; localStorage.setItem('xp', n); return n; });

  const handleSelectAnswer = (key) => {
    if (selectedAnswer || feedback) return;
    const q = generatedQuiz.questions[currentQ];
    const isCorrect = key === q.correct_answer;
    setSelectedAnswer(key); setFeedback(isCorrect ? 'correct' : 'wrong'); setTimerActive(false);
    setAnswers(prev => ({ ...prev, [q.id]: key }));
    if (isCorrect) {
      const earned = XP_PER_CORRECT + (timeLeft > 20 ? 5 : 0);
      setScore(prev => prev + 1); addXP(earned);
      setXpAnimation(`+${earned} XP`); setTimeout(() => setXpAnimation(null), 1500);
    }
    setTimeout(() => moveToNext(), 1500);
  };

  const moveToNext = () => {
    setShowHint(false); setSelectedAnswer(null); setFeedback(null);
    if (currentQ + 1 < generatedQuiz.questions.length) {
      setCurrentQ(prev => prev + 1); setTimeLeft(TIMER_SECONDS); setTimerActive(true);
    } else {
      addXP(XP_PER_COMPLETE);
      const newStreak = streak + 1; setStreak(newStreak); localStorage.setItem('streak', newStreak);
      setEarnedBadges(BADGES.filter(b => b.condition(score, generatedQuiz.questions.length, timeLeft)));
      setPhase('result'); setTimerActive(false);
    }
  };

  const handleChange = (e) => setFormData({ ...formData, [e.target.name]: e.target.value });

  const resetAll = () => {
    setPhase('form'); setGeneratedQuiz(null); setTextContent(''); setAnswers({});
    setScore(0); setCurrentQ(0); setSelectedAnswer(null); setFeedback(null); setEarnedBadges([]);
    stopSpeaking();
  };

  const level = getLevel(xp);
  const timerColor = timeLeft > 15 ? '#4caf50' : timeLeft > 7 ? '#ff9800' : '#f44336';

  const XPBar = () => (
    <div style={{ display:'flex', alignItems:'center', gap:'12px', background:'white', borderRadius:'12px', padding:'12px 20px', marginBottom:'16px', boxShadow:'0 2px 8px rgba(0,0,0,0.08)' }}>
      <span>⚡</span>
      <div style={{ flex:1 }}>
        <div style={{ display:'flex', justifyContent:'space-between', marginBottom:'4px' }}>
          <span style={{ fontWeight:'700', color:level.color }}>{level.name}</span>
          <span style={{ color:'#666', fontSize:'0.85rem' }}>{xp} XP</span>
        </div>
        <div style={{ background:'#eee', borderRadius:'99px', height:'6px' }}>
          <div style={{ background:level.color, height:'6px', borderRadius:'99px', width:`${Math.min((xp%100),100)}%`, transition:'width 0.5s' }} />
        </div>
      </div>
      <span>🔥 {streak}</span>
    </div>
  );

  if (phase === 'form') return (
    <div className="quiz-generator-container">
      <XPBar />
      <div className="glass-card generator-form-card">
        <h2>✨ NCERT AI Learning</h2>
        <p>Enter a topic → Read → Quiz auto-generates with XP rewards!</p>
        <form onSubmit={(e) => handleGenerateText(null, null, e)}>
          <div className="form-group">
            <label>Class</label>
            <select name="standard" value={formData.standard} onChange={handleChange}>
              {['6','7','8','9','10'].map(c => <option key={c} value={c}>Class {c}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label>Subject</label>
            <select name="subject" value={formData.subject} onChange={handleChange}>
              {['Science','Mathematics','Social Science','English'].map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label>Chapter Name</label>
            <input type="text" name="chapter" value={formData.chapter} onChange={handleChange} placeholder="e.g. Crop Production" required />
          </div>
          <div className="form-group">
            <label>Topic</label>
            <input type="text" name="topic" value={formData.topic} onChange={handleChange} placeholder="e.g. Photosynthesis" required />
          </div>
          <button type="submit" className="generate-btn" disabled={loading}>{loading ? '🔮 Loading...' : '📖 Start Learning'}</button>
          {error && <div className="error-message">{error}</div>}
        </form>
      </div>
    </div>
  );

  if (phase === 'reading') return (
    <div className="quiz-generator-container">
      <XPBar />
      <div className="glass-card results-card">
        <div className="results-header">
          <h3>📚 {formData.topic}</h3>
          <span className="badge">{formData.subject}</span>
        </div>
        {loading ? (
          <div style={{ textAlign:'center', padding:'40px' }}>
            <div className="spinner" />
            <p>🧠 Analyzing NCERT textbooks...</p>
          </div>
        ) : (
          <>
            <div style={{ display:'flex', gap:'8px', marginBottom:'16px' }}>
              <button onClick={() => speak(textContent)} style={{ padding:'8px 16px', borderRadius:'8px', border:'none', background: isSpeaking ? '#ff9800' : '#667eea', color:'white', cursor:'pointer' }}>
                {isSpeaking ? '🔊 Speaking...' : '🔊 Read Aloud'}
              </button>
              {isSpeaking && <button onClick={stopSpeaking} style={{ padding:'8px 16px', borderRadius:'8px', border:'none', background:'#f44336', color:'white', cursor:'pointer' }}>⏹ Stop</button>}
            </div>
            <div style={{ lineHeight:'1.8', fontSize:'1rem', padding:'20px', background:'#f8f9ff', borderRadius:'12px', marginBottom:'24px', whiteSpace:'pre-wrap', color:'#1a1a2e' }}>
              {textContent}
            </div>
            <div style={{ textAlign:'center' }}>
              <p style={{ marginBottom:'12px', color:'#666' }}>✅ Done reading? Earn XP! 🎮</p>
              <button className="generate-btn" onClick={handleDoneReading} style={{ background:'linear-gradient(135deg, #667eea, #764ba2)' }}>
                🎯 I'm Done Reading — Start Quiz!
              </button>
            </div>
          </>
        )}
        {error && <div className="error-message">{error}</div>}
      </div>
    </div>
  );

  if (phase === 'quiz') {
    if (loading) return (
      <div className="quiz-generator-container">
        <div className="glass-card results-card" style={{ textAlign:'center', padding:'60px' }}>
          <div className="spinner" /><p>⚡ Generating quiz from NCERT...</p>
        </div>
      </div>
    );
    if (!generatedQuiz) return null;
    const q = generatedQuiz.questions[currentQ];
    const progress = (currentQ / generatedQuiz.questions.length) * 100;
    return (
      <div className="quiz-generator-container">
        {xpAnimation && (
          <div style={{ position:'fixed', top:'20px', right:'20px', zIndex:9999, background:'#4caf50', color:'white', padding:'10px 20px', borderRadius:'99px', fontWeight:'700', fontSize:'1.2rem', animation:'fadeUp 1.5s ease forwards' }}>
            {xpAnimation}
          </div>
        )}
        <XPBar />
        <div className="glass-card results-card">
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'12px' }}>
            <span style={{ fontWeight:'700', color:'#667eea' }}>Q{currentQ+1} / {generatedQuiz.questions.length}</span>
            <span style={{ fontWeight:'700', color:'#4caf50' }}>⚡ {xp} XP</span>
            <div style={{ width:'48px', height:'48px', borderRadius:'50%', background:`conic-gradient(${timerColor} ${(timeLeft/TIMER_SECONDS)*360}deg, #eee 0deg)`, display:'flex', alignItems:'center', justifyContent:'center', fontWeight:'700', fontSize:'0.9rem', color:timerColor }}>
              {timeLeft}
            </div>
          </div>
          <div style={{ background:'#eee', borderRadius:'99px', height:'8px', marginBottom:'20px' }}>
            <div style={{ background:'linear-gradient(135deg, #667eea, #764ba2)', height:'8px', borderRadius:'99px', width:`${progress}%`, transition:'width 0.4s' }} />
          </div>
          <span style={{ padding:'4px 12px', borderRadius:'99px', fontSize:'0.75rem', fontWeight:'700', background: q.difficulty==='EASY'?'#e8f5e9':q.difficulty==='MEDIUM'?'#fff3e0':'#fce4ec', color: q.difficulty==='EASY'?'#2e7d32':q.difficulty==='MEDIUM'?'#e65100':'#c62828' }}>
            {q.difficulty}
          </span>
          <p style={{ fontSize:'1.15rem', fontWeight:'700', color:'#1a1a2e', margin:'16px 0', lineHeight:'1.6' }}>{q.question}</p>
          <div style={{ display:'flex', flexDirection:'column', gap:'10px' }}>
            {Object.entries(q.options).map(([key, val]) => {
              let bg='#f5f5f5', border='2px solid #eee', color='#1a1a2e';
              if (feedback) {
                if (key===q.correct_answer) { bg='#e8f5e9'; border='2px solid #4caf50'; color='#2e7d32'; }
                else if (key===selectedAnswer) { bg='#fce4ec'; border='2px solid #f44336'; color='#c62828'; }
              } else if (selectedAnswer===key) { bg='#e8eaf6'; border='2px solid #667eea'; }
              return (
                <div key={key} onClick={() => handleSelectAnswer(key)} style={{ padding:'12px 16px', borderRadius:'10px', cursor:feedback?'default':'pointer', background:bg, border, color, fontWeight:'500', transition:'all 0.2s' }}>
                  <strong>{key})</strong> {val}
                </div>
              );
            })}
          </div>
          {feedback && (
            <div style={{ marginTop:'16px', padding:'12px', borderRadius:'10px', textAlign:'center', background:feedback==='correct'?'#e8f5e9':'#fce4ec', color:feedback==='correct'?'#2e7d32':'#c62828', fontWeight:'700', fontSize:'1.1rem' }}>
              {feedback==='correct' ? '✅ Correct! Well done!' : `❌ Wrong! Correct: ${q.correct_answer}) ${q.options[q.correct_answer]}`}
            </div>
          )}
          {!feedback && (
            <div style={{ marginTop:'16px', textAlign:'center' }}>
              <button onClick={() => { setShowHint(!showHint); if (!showHint) addXP(-2); }} style={{ background:'none', border:'1px dashed #667eea', color:'#667eea', padding:'6px 16px', borderRadius:'8px', cursor:'pointer', fontSize:'0.9rem' }}>
                💡 {showHint ? 'Hide Hint' : 'Show Hint (-2 XP)'}
              </button>
              {showHint && <div style={{ marginTop:'10px', padding:'10px', background:'#fff8e1', borderRadius:'8px', color:'#e65100', fontSize:'0.9rem' }}>📖 Refer to: <strong>{q.ncert_reference}</strong></div>}
            </div>
          )}
        </div>
        <style>{`@keyframes fadeUp { 0%{opacity:1;transform:translateY(0)} 100%{opacity:0;transform:translateY(-40px)} }`}</style>
      </div>
    );
  }

  if (phase === 'result') {
    const total = generatedQuiz.questions.length;
    const percentage = Math.round((score / total) * 100);
    const emoji = percentage >= 80 ? '🏆' : percentage >= 60 ? '👍' : '📚';
    return (
      <div className="quiz-generator-container">
        <div className="glass-card results-card" style={{ textAlign:'center' }}>
          <h2 style={{ fontSize:'3rem' }}>{emoji}</h2>
          <h3 style={{ color:'#1a1a2e' }}>Quiz Complete!</h3>
          <p style={{ fontSize:'2.5rem', fontWeight:'800', color:'#667eea' }}>{score} / {total}</p>
          <p style={{ fontSize:'1.1rem', color:'#666' }}>{percentage}%</p>
          <div style={{ background:'linear-gradient(135deg, #667eea, #764ba2)', color:'white', borderRadius:'12px', padding:'16px', margin:'16px 0' }}>
            <p style={{ margin:0, fontSize:'1.1rem' }}>⚡ Total XP: <strong>{xp}</strong></p>
            <p style={{ margin:'4px 0 0', fontSize:'0.9rem', opacity:0.9 }}>Level: <strong>{level.name}</strong> | 🔥 Streak: <strong>{streak}</strong></p>
          </div>
          {earnedBadges.length > 0 && (
            <div style={{ marginBottom:'16px' }}>
              <p style={{ fontWeight:'700', color:'#1a1a2e' }}>🎖️ Badges Earned:</p>
              <div style={{ display:'flex', gap:'8px', justifyContent:'center', flexWrap:'wrap' }}>
                {earnedBadges.map(b => <span key={b.id} style={{ background:'#fff3e0', border:'2px solid #ff9800', borderRadius:'99px', padding:'6px 14px', fontSize:'0.9rem', fontWeight:'600' }}>{b.label}</span>)}
              </div>
            </div>
          )}
          <p style={{ color:percentage>=60?'#2e7d32':'#e65100', fontWeight:'600' }}>
            {percentage>=80 ? '🎉 Excellent! You mastered this topic!' : percentage>=60 ? '👍 Good job! Review a few points.' : '📖 Keep practicing — re-read the topic!'}
          </p>
          <div style={{ textAlign:'left', marginTop:'24px' }}>
            <p style={{ fontWeight:'700', color:'#1a1a2e', marginBottom:'12px' }}>📋 Answer Review:</p>
            {generatedQuiz.questions.map((q, i) => (
              <div key={q.id} style={{ padding:'12px', marginBottom:'10px', borderRadius:'8px', background:answers[q.id]===q.correct_answer?'#e8f5e9':'#fce4ec', borderLeft:`4px solid ${answers[q.id]===q.correct_answer?'#4caf50':'#f44336'}` }}>
                <p style={{ fontWeight:'600', color:'#1a1a2e', margin:'0 0 6px' }}>Q{i+1}: {q.question}</p>
                <p style={{ margin:0, color:'#555' }}>Your answer: <strong>{answers[q.id]}) {q.options[answers[q.id]]}</strong></p>
                {answers[q.id] !== q.correct_answer && <p style={{ color:'#2e7d32', margin:'4px 0 0' }}>✅ Correct: <strong>{q.correct_answer}) {q.options[q.correct_answer]}</strong></p>}
              </div>
            ))}
          </div>
          <div style={{ display:'flex', gap:'12px', marginTop:'24px', justifyContent:'center', flexWrap:'wrap' }}>
            <button className="generate-btn" onClick={() => { setPhase('reading'); setAnswers({}); setScore(0); setCurrentQ(0); setSelectedAnswer(null); setFeedback(null); setEarnedBadges([]); }}>🔄 Re-read Topic</button>
            <button className="generate-btn" onClick={resetAll} style={{ background:'linear-gradient(135deg, #f093fb, #f5576c)' }}>📚 New Topic</button>
          </div>
        </div>
      </div>
    );
  }
};

export default QuizGenerator;