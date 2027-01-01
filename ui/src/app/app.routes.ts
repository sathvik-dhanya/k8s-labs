import { Routes } from '@angular/router';
import { Home, LessonsPage } from './pages/home';
import { LessonPage } from './pages/lesson';
import { PlaygroundPage } from './pages/playground';

export const routes: Routes = [
  { path: '', component: Home, title: 'k8s lab' },
  { path: 'lessons', component: LessonsPage, title: 'Lessons · k8s lab' },
  { path: 'lessons/:id', component: LessonPage, title: 'Lesson · k8s lab' },
  { path: 'playground', component: PlaygroundPage, title: 'Playground · k8s lab' },
  { path: '**', redirectTo: '' },
];
